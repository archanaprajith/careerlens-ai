import { useEffect, useRef, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react'
import { blankDraft, previewReport, validatePdf, stages, type Draft, type AnalysisReport, type SubmissionStatus } from './workflow'
import { getSupabaseConfigError, isSupabaseConfigured, RESUME_BUCKET, RESUME_TABLE } from './lib/supabase'
import {
  fetchResumeAnalysisStatus,
  ResumeSubmissionError,
  submitResumeToSupabase,
  type ResumeAnalysisStatusRecord,
  type SubmissionPhase,
} from './lib/resumeAnalysis'

const glyphs = {
  scan: 'M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m12-6v4a2 2 0 0 1-2 2h-4M3 12h18M8 8h8m-8 8h6',
  spark: 'M12 2 14.9 9.1 22 12l-7.1 2.9L12 22l-2.9-7.1L2 12l7.1-2.9L12 2Z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  left: 'M20 12H5m6 6-6-6 6-6',
  down: 'M12 4v15m-6-6 6 6 6-6',
  shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-3-10 2 2 4-4',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h6',
  chart: 'M4 4v16h16M9 15v-4m5 4V7m5 8V4',
  target: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-4 0a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-4 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  bulb: 'M9 18h6m-5 4h4M8 15a6 6 0 1 1 8 0l-1 3H9l-1-3Z',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
  check: 'm5 12 4 4L19 6',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 2 9 6 9-6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M6 18 18 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.1',
} as const
type IconName = keyof typeof glyphs
function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={glyphs[name]} /></svg>
}

const shell = 'mx-auto w-full max-w-[1328px] px-5 sm:px-9 lg:px-14'
const primary = 'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark focus-visible:outline-brand disabled:cursor-wait disabled:opacity-70'
const secondary = 'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg border border-[#c9bdc6] bg-transparent px-5 py-2.5 text-sm font-semibold text-brand transition hover:border-brand hover:bg-white'
const card = 'rounded-2xl border border-line bg-white shadow-[0_8px_30px_#3a0f3408]'
const caption = 'text-sm font-semibold tracking-[0.12em] uppercase text-brand'
const features: { icon: IconName; title: string; text: string }[] = [
  { icon: 'scan', title: 'AI Resume Evaluation', text: 'See how your resume communicates your experience and which details deserve more attention.' },
  { icon: 'chart', title: 'Skills Analysis', text: 'Identify the technical skills, professional skills, and expertise your resume already demonstrates.' },
  { icon: 'target', title: 'Strength Identification', text: 'Find the achievements and experience that make the strongest case for your candidacy.' },
  { icon: 'bulb', title: 'Improvement Insights', text: 'Spot missing context, vague statements, and places where a specific example would help.' },
  { icon: 'spark', title: 'Personalized Recommendations', text: 'Get concrete suggestions you can use to revise your resume before your next application.' },
  { icon: 'file', title: 'Professional PDF Report', text: 'Receive a detailed analysis by email so you can revisit it while you edit.' },
]
const steps: { icon: IconName; title: string; text: string }[] = [
  { icon: 'upload', title: 'Upload Your Resume', text: 'Select your PDF and add a few details about your job search.' },
  { icon: 'spark', title: 'AI Analyses Your Content', text: 'Groq AI reviews the text extracted from your resume.' },
  { icon: 'file', title: 'Generate Your Report', text: 'Your evaluation is formatted as a professional PDF.' },
  { icon: 'mail', title: 'Receive Your Insights', text: 'The completed PDF is delivered to the email you provided.' },
]

function Brand() {
  return <a href="#/" className="inline-flex min-h-11 items-center gap-2.5 rounded-lg text-brand" aria-label="CareerLens AI home"><span className="grid size-9 place-items-center rounded-[10px] bg-brand text-gold"><Icon name="scan" size={21} /></span><span className="font-display text-[22px] font-bold tracking-[-0.05em]">CareerLens<span className="ml-1.5">AI</span></span></a>
}

function Header({ route }: { route: string }) {
  const [open, setOpen] = useState(false)
  const links = [{ href: '#/', label: 'Home' }, { href: '#/features', label: 'Features' }, { href: '#/how-it-works', label: 'How It Works' }, { href: '#/about', label: 'About' }]
  return <header className="relative z-20 border-b border-line bg-white">
    <div className={`${shell} flex h-[76px] items-center justify-between gap-4`}>
      <Brand />
      <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex lg:gap-9">
        {links.map(({ href, label }) => <a key={href} aria-current={`#${route}` === href ? 'page' : undefined} href={href} className={`relative inline-flex min-h-11 items-center rounded-md text-sm font-medium transition hover:text-brand ${`#${route}` === href ? 'text-brand after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:bg-gold' : 'text-muted'}`}>{label}</a>)}
      </nav>
      <a className={`${primary} hidden min-h-11 md:inline-flex`} href="#/submit">Analyze Resume <Icon name="arrow" size={16} /></a>
      <button type="button" className="grid size-11 place-items-center rounded-lg border border-line md:hidden" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
    </div>
    {open && <nav id="mobile-navigation" aria-label="Mobile navigation" className={`${shell} grid gap-1 border-t border-line bg-white py-3 md:hidden`}>
      {links.map(({ href, label }) => <a key={href} href={href} aria-current={`#${route}` === href ? 'page' : undefined} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-md px-2 text-sm font-semibold hover:bg-paper">{label}</a>)}
      <a href="#/submit" onClick={() => setOpen(false)} className={`${primary} mt-1 w-fit`}>Analyze Resume <Icon name="arrow" size={16} /></a>
    </nav>}
  </header>
}

function ScoreRing({ value, scale = 100, compact = false }: { value?: number; scale?: number; compact?: boolean }) {
  const hasScore = typeof value === 'number' && Number.isFinite(value) && scale > 0 && value >= 0 && value <= scale
  return <div role="img" aria-label={hasScore ? `Resume score: ${value} out of ${scale}` : 'Resume score: not available'} className={`relative shrink-0 ${compact ? 'size-[86px] sm:size-[100px]' : 'size-36'}`}>
    <svg aria-hidden="true" viewBox="0 0 108 108" className="size-full -rotate-90"><circle cx="54" cy="54" r="45" fill="none" stroke="var(--color-silver)" strokeWidth="8" /><circle cx="54" cy="54" r="45" pathLength="100" fill="none" stroke={hasScore ? 'var(--color-brand)' : 'var(--color-gold)'} strokeWidth="8" strokeDasharray={`${hasScore ? value / scale * 100 : 4} 100`} strokeLinecap="round" /></svg>
    <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center"><strong className="font-display text-3xl leading-none tracking-tight text-brand">{hasScore ? value : '—'}</strong><span className="mt-1 text-xs font-semibold text-muted">{hasScore ? `OF ${scale}` : 'SCORE'}</span></div>
  </div>
}

function SkillTags({ skills }: { skills: string[] }) {
  return <ul aria-label="Identified skills" className="flex flex-wrap gap-2">{skills.map((skill) => <li key={skill} className="rounded-md border border-line bg-paper px-2.5 py-1 text-sm font-medium text-brand">{skill}</li>)}</ul>
}

function HeroReport() {
  return <div className="relative isolate mx-auto w-full max-w-[555px] overflow-hidden rounded-[22px] border border-brand bg-brand px-4 pb-5 pt-4 text-white sm:px-7 sm:pb-6 sm:pt-6">
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(#ffffff13_1px,transparent_1px),linear-gradient(90deg,#ffffff13_1px,transparent_1px)] [background-size:24px_24px] [mask-image:linear-gradient(150deg,transparent,#000)]" />
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" viewBox="0 0 520 500" fill="none">
      <circle cx="438" cy="339" r="220" stroke="#ffffff30" /><circle cx="438" cy="339" r="182" stroke="#ffffff27" />
      <circle cx="438" cy="339" r="144" stroke="#ffffff27" /><path d="M22 113v-15h15m445 265h15v-15m-39-246h14m-7-7v14" stroke="#EAAA00" /><circle cx="71" cy="403" r="4" fill="#EAAA00" />
    </svg>
    <div className="flex items-center justify-between gap-2 border-b border-white/25 pb-3 text-xs font-semibold uppercase tracking-[0.13em]"><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-gold" /> Report preview</span><span className="text-silver">01 / CareerLens AI</span></div>
    <div className="mx-auto my-6 max-w-[400px] rounded-xl bg-white p-3.5 text-ink shadow-[0_16px_42px_#19071580] sm:my-8 sm:p-5">
      <div className="flex items-center gap-3 border-b border-line pb-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-paper text-brand"><Icon name="file" size={20} /></div>
        <div className="min-w-0 flex-1"><p className="font-display text-lg font-bold leading-tight text-brand">Resume Analysis</p><p className="mt-1 text-sm leading-tight text-muted">{previewReport.role}</p></div>
        <span className="rounded bg-gold/25 px-2 py-1 text-xs font-semibold text-brand">Sample</span>
      </div>
      <div className="my-3.5 flex items-center gap-3 rounded-lg bg-paper p-2 sm:gap-4 sm:p-3">
        <ScoreRing compact />
        <div><p className="text-xs font-semibold uppercase tracking-wider text-muted">Overall assessment</p><p className="mt-1 font-display text-lg font-bold leading-tight text-brand">Resume overview</p><p className="mt-1 text-sm leading-snug text-muted">Score shown after analysis.</p></div>
      </div>
      <p className="mb-2 text-sm font-semibold text-brand">Skills overview</p>
      <SkillTags skills={previewReport.skills.slice(0, 3)} />
      <div className="mt-3.5 grid gap-2 border-t border-line pt-3 text-sm leading-snug">
        <p className="flex items-center gap-2"><Icon name="check" size={16} /><span><strong>Strength:</strong> Design systems experience</span></p>
        <p className="flex items-center gap-2"><Icon name="bulb" size={16} /><span><strong>Suggestion:</strong> Show measurable outcomes</span></p>
      </div>
    </div>
    <a href="#/results" className="flex min-h-11 items-center justify-between gap-3 rounded-md border-t border-white/25 px-1 text-sm font-semibold transition hover:text-gold"><span>Explore the sample report</span><span className="text-gold"><Icon name="arrow" size={18} /></span></a>
  </div>
}

function Landing() {
  return <>
    <section className="border-b border-line bg-paper">
      <div className={`${shell} grid items-center gap-10 py-12 sm:py-16 lg:min-h-[610px] lg:grid-cols-[1.10fr_1fr] lg:gap-10 xl:gap-16`}>
        <div className="min-w-0">
          <p className="mb-6 inline-flex items-center gap-2.5 rounded-sm border border-[#3a0f3426] px-2.5 py-1.5 text-xs font-bold uppercase tracking-[0.105em] text-brand"><span className="size-2 rounded-full bg-gold" /> AI-powered resume intelligence</p>
          <h1 className="max-w-[660px] text-[clamp(2.6rem,5.55vw,5.05rem)] font-bold leading-[0.99] tracking-[-0.068em]">Your Experience Deserves a Better <span className="relative isolate inline-block after:absolute after:inset-x-0 after:bottom-[0.035em] after:-z-10 after:h-[0.115em] after:bg-gold">Perspective.</span></h1>
          <p className="mt-6 max-w-[500px] text-base leading-[1.75] text-muted sm:text-[17px]">Understand your resume beyond the surface. Discover your strengths, identify improvement opportunities and receive meaningful AI-powered insights to move your career forward.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#/submit" className={`${primary} min-h-[52px]`}>Analyze My Resume <Icon name="arrow" size={18} /></a>
            <a href="#/how-it-works" className={`${secondary} min-h-[52px]`}>Discover How It Works <Icon name="down" size={16} /></a>
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted"><Icon name="shield" size={17} /> {isSupabaseConfigured ? 'Your PDF is uploaded to private storage when you submit.' : 'Connect Supabase to enable private PDF uploads.'}</p>
        </div>
        <HeroReport />
      </div>
    </section>
    <div className="border-b border-line bg-[#eef0f2]">
      <div className={`${shell} grid gap-4 py-5 sm:grid-cols-3 sm:gap-0`}>
        {([{ name: 'scan', title: 'AI-powered evaluation' }, { name: 'target', title: 'Personalized insights' }, { name: 'mail', title: 'PDF report by email' }] as const).map(({ name, title }) => <div className="flex items-center gap-3 text-brand sm:justify-center sm:border-r sm:border-[#c8cfd5] sm:last:border-r-0" key={title}><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#c8cfd5] bg-white"><Icon name={name} size={18} /></span><span className="text-sm font-semibold">{title}</span></div>)}
      </div>
    </div>
    <section id="features" tabIndex={-1} aria-labelledby="features-title" className={`${shell} scroll-mt-6 py-16 sm:py-[76px]`}>
      <div className="mx-auto max-w-[710px] text-center"><p className={caption}>A closer look</p><h2 id="features-title" className="mt-3 text-4xl font-bold leading-tight tracking-[-0.055em] sm:text-[52px]">More Than Just a Resume Score</h2><p className="mt-3 text-base leading-relaxed text-muted">Understand how your resume reads and what to change before your next application.</p></div>
      <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(({ icon, title, text }, index) => <article className={`${card} p-6 transition hover:border-brand/35`} key={title}><div className="flex items-start justify-between gap-3"><span className="grid size-11 place-items-center rounded-lg bg-paper text-brand"><Icon name={icon} size={21} /></span><span className="font-display text-sm font-semibold text-muted">0{index + 1}</span></div><h3 className="mt-5 text-xl font-bold tracking-tight">{title}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{text}</p></article>)}</div>
    </section>
    <section id="how-it-works" tabIndex={-1} aria-labelledby="how-title" className="scroll-mt-6 border-y border-line bg-paper">
      <div className={`${shell} py-16 sm:py-20`}>
        <p className={caption}>How it works</p><h2 id="how-title" className="mt-3 text-4xl font-bold tracking-[-0.055em] sm:text-[48px]">From resume to report.</h2>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{steps.map(({ title, text, icon }, index) => <li className={`${card} relative p-5`} key={title}><div className="flex items-center justify-between"><span className="grid size-10 place-items-center rounded-lg bg-gold/25 text-brand"><Icon name={icon} size={20} /></span><span className="font-display text-sm font-bold text-muted">STEP 0{index + 1}</span></div><h3 className="mt-4 text-lg font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-muted">{text}</p></li>)}</ol>
      </div>
    </section>
    <section id="about" tabIndex={-1} aria-labelledby="about-title" className={`${shell} grid scroll-mt-6 gap-8 py-16 md:grid-cols-2 sm:py-20`}>
      <div><p className={caption}>About the platform</p><h2 id="about-title" className="mt-3 text-4xl font-bold tracking-[-0.055em] sm:text-[48px]">Why CareerLens AI?</h2><p className="mt-4 max-w-lg text-base leading-relaxed text-muted">See Your Resume Through the Eyes of AI. A second reading can reveal gaps that are hard to spot when you already know the story behind every bullet.</p></div>
      <div className={`${card} p-5 sm:p-7`}><h3 className="text-xl font-bold">How AI helps job seekers</h3><ul className="mt-4 grid gap-3">{['See which achievements stand out on the page.', 'Find places to add context or measurable outcomes.', 'Decide what to revise first without losing your own voice.'].map((text) => <li key={text} className="flex items-start gap-3 text-sm leading-relaxed text-muted"><span className="rounded bg-gold/25 p-1 text-brand"><Icon name="check" size={15} /></span>{text}</li>)}</ul></div>
    </section>
    <section className={`${shell} pb-16 sm:pb-20`}><div className="rounded-2xl bg-brand px-5 py-12 text-center text-white sm:px-10"><span className="mx-auto grid size-11 place-items-center rounded-lg border border-white/30 text-gold"><Icon name="spark" size={22} /></span><h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">See your resume from a different angle.</h2><p className="mx-auto mt-3 max-w-xl text-base text-silver">Start with your resume, or explore a sample report to see what kind of feedback to expect.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><a href="#/submit" className={`${primary} bg-gold text-brand hover:bg-white`}>Analyze My Resume <Icon name="arrow" size={17} /></a><a href="#/results" className={`${secondary} border-white/50 text-white hover:text-brand`}>View Sample Report</a></div></div></section>
  </>
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="flex items-start gap-2.5 rounded-lg border border-line bg-paper p-3.5 text-sm leading-relaxed text-brand"><Icon name="info" size={18} /> <div>{children}</div></div>
}

function Workflow({ current, submissionId, children }: { current: number; submissionId?: string | null; children: ReactNode }) {
  const idQuery = submissionId ? `?id=${encodeURIComponent(submissionId)}` : ''
  return <div className="h-full bg-paper"><div className={`${shell} pb-16 pt-7 sm:pt-10`}>
    <a href={current === 1 ? '#/' : current === 2 ? '#/submit' : `#/processing${idQuery}`} className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-muted hover:text-brand"><Icon name="left" size={17} /> {current === 1 ? 'Back to home' : current === 2 ? 'Back to submission' : 'Back to processing'}</a>
    <div className="mx-auto mt-4 max-w-2xl">
      <ol aria-label="Analysis pages" className="mb-7 flex flex-wrap gap-x-5 gap-y-2 sm:gap-x-8">{['Submit', 'Processing', 'Completion'].map((label, index) => <li key={label} aria-current={current === index + 1 ? 'step' : undefined} className={`flex items-center gap-2 text-sm font-semibold ${current === index + 1 ? 'text-brand' : 'text-muted'}`}><span className={`grid size-7 place-items-center rounded-full ${current === index + 1 ? 'bg-gold text-brand' : 'bg-silver'}`}>{index + 1}</span>{label}</li>)}</ol>
      {children}
    </div>
  </div></div>
}

const inputClass = 'mt-1.5 w-full rounded-lg border border-[#b8b0bc] bg-white px-3 py-2.5 text-sm font-normal text-ink placeholder:text-muted focus:border-brand'
function UploadField({ file, onChange, busy, onBusy, error, onError, disabled = false }: { file: File | null; onChange: (file: File | null) => void; busy: boolean; onBusy: (value: boolean) => void; error: string; onError: (error: string) => void; disabled?: boolean }) {
  const [drag, setDrag] = useState(false)
  const chooser = useRef<HTMLInputElement>(null)
  const uploadButton = useRef<HTMLButtonElement>(null)
  const checking = useRef(false)
  async function selectFile(selected?: File) {
    if (!selected || checking.current || disabled) return
    checking.current = true
    onBusy(true)
    onError('')
    const problem = await validatePdf(selected)
    if (problem) onError(problem)
    else onChange(selected)
    checking.current = false
    onBusy(false)
  }
  const size = file && (file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`)
  return <div><p className="mb-1.5 text-sm font-semibold">Resume PDF <span className="text-muted">(required)</span></p>
    <input ref={chooser} type="file" accept=".pdf,application/pdf" className="hidden" disabled={busy || disabled} onChange={(event) => { void selectFile(event.target.files?.[0]); event.target.value = '' }} />
    <div className={`flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3.5 ${drag ? 'border-brand bg-gold/15' : 'border-[#a89cab] bg-paper'}`} onDragOver={(event) => { event.preventDefault(); if (!disabled) setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(event) => { event.preventDefault(); setDrag(false); void selectFile(event.dataTransfer.files[0]) }}>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-silver text-brand"><Icon name={file ? 'file' : 'upload'} /></span>
      <div className="min-w-0 flex-1 basis-32 text-sm" aria-live="polite"><p className="wrap-anywhere font-semibold">{busy ? 'Checking your PDF…' : file?.name ?? 'Drop your PDF here'}</p><p id="pdf-help" className="mt-1 text-muted">{file && !busy ? `${size} · ${isSupabaseConfigured ? 'Selected locally · uploads on submit' : 'Selected locally, not uploaded'}` : 'PDF only · up to 10 MB'}</p></div>
      <button ref={uploadButton} type="button" aria-describedby={error ? 'pdf-help pdf-error' : 'pdf-help'} disabled={busy || disabled} onClick={() => chooser.current?.click()} className={`${secondary} min-h-11 px-3 disabled:opacity-70`}>{file ? 'Replace PDF' : 'Choose PDF'}</button>
      {file && <button type="button" disabled={busy || disabled} aria-label="Remove PDF" onClick={() => { onChange(null); onError(''); uploadButton.current?.focus() }} className="grid size-11 shrink-0 place-items-center rounded-lg text-brand hover:bg-silver disabled:opacity-70"><Icon name="close" size={18} /></button>}
    </div>
    {error && <p role="alert" id="pdf-error" className="mt-2 border-l-2 border-brand pl-2 text-sm font-semibold text-brand">{error}</p>}
  </div>
}

function Submission({ draft, setDraft, onSubmitted }: { draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>; onSubmitted: (status: SubmissionStatus) => void }) {
  const [error, setError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [checking, setChecking] = useState(false)
  const [phase, setPhase] = useState<'idle' | SubmissionPhase>('idle')
  const submitting = phase !== 'idle'
  const fields = [{ key: 'name', label: 'Full Name', type: 'text', hint: 'e.g. Alex Morgan', auto: 'name', required: true }, { key: 'email', label: 'Email Address', type: 'email', hint: 'e.g. alex@example.com', auto: 'email', required: true }, { key: 'role', label: 'Target Job Role', type: 'text', hint: 'e.g. Product Designer', auto: 'organization-title', required: false }] as const
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (checking || submitting) return
    if (!draft.resume) { setError('Attach a PDF to continue.'); return }
    setError('')
    setSubmitError('')
    try {
      const status = await submitResumeToSupabase({ ...draft, resume: draft.resume }, setPhase)
      onSubmitted(status)
      window.location.hash = status.reference
        ? `/processing?id=${encodeURIComponent(status.reference)}`
        : '/processing'
    } catch (err) {
      if (err instanceof ResumeSubmissionError) {
        console.error('Submit handler error:', {
          stage: err.stage,
          code: err.code,
          message: err.rawMessage ?? err.message,
          details: err.details,
        })
      } else {
        console.error('Submit handler error:', err)
      }
      setSubmitError(err instanceof Error ? err.message : 'Submission failed. Please try again.')
    } finally {
      setPhase('idle')
    }
  }
  return <Workflow current={1}><div className={`${card} p-5 sm:p-8`}>
    <p className={caption}>Resume submission</p><h1 className="mt-2 text-4xl font-bold tracking-[-0.05em] sm:text-5xl">Let’s Take a Closer Look at Your Resume.</h1><p className="mb-5 mt-3 text-sm leading-relaxed text-muted">Upload your resume and provide a few details to receive your personalized AI-powered evaluation.</p>
    {isSupabaseConfigured ? (
      <Notice><strong>Private upload enabled.</strong> Submitting uploads your PDF to the private <code>{RESUME_BUCKET}</code> bucket and saves your details in <code>{RESUME_TABLE}</code>.</Notice>
    ) : (
      <Notice><strong>Supabase not configured.</strong> {getSupabaseConfigError()}</Notice>
    )}
    <form className="mt-6 grid gap-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">{fields.map(({ key, label, hint, type, auto, required }) => <label key={key} className={`block text-sm font-semibold ${key === 'role' ? 'sm:col-span-2' : ''}`}>{label} <span className="font-normal text-muted">({required ? 'required' : 'optional'})</span><input value={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} required={required} disabled={submitting} pattern={key === 'name' ? '.*\\S.*' : undefined} type={type} placeholder={hint} autoComplete={auto} maxLength={200} className={`${inputClass} min-h-11 disabled:opacity-70`} /></label>)}</div>
      <UploadField file={draft.resume} onChange={(resume) => setDraft((current) => ({ ...current, resume }))} busy={checking} onBusy={setChecking} error={error} onError={setError} disabled={submitting} />
      <details className="rounded-lg border border-line px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-brand">Job Description <span className="font-normal text-muted">(optional)</span></summary><div className="pb-3"><label className="sr-only" htmlFor="job-description">Job description</label><textarea id="job-description" disabled={submitting} className={`${inputClass} block min-h-24 resize-y disabled:opacity-70`} placeholder="Paste the responsibilities and requirements for the role." maxLength={10000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></div></details>
      {submitError && <div role="alert" className="wrap-anywhere whitespace-pre-wrap rounded-lg border border-brand bg-paper p-3.5 text-sm font-semibold text-brand">{submitError}</div>}
      <button type="submit" disabled={checking || submitting} className={`${primary} mt-2 w-full sm:w-fit`}>{phase === 'uploading' ? 'Uploading PDF…' : phase === 'saving' ? 'Saving submission…' : 'Analyze My Resume'} <Icon name="arrow" size={17} /></button>
    </form>
  </div></Workflow>
}

function SubmissionDetails({ draft, status }: { draft: Draft; status?: SubmissionStatus }) {
  const rows = [
    { label: 'Full name', value: status?.name || draft.name.trim() || 'Not provided' },
    { label: 'Registered email', value: status?.email || draft.email.trim() || 'Not provided' },
    { label: 'Submission reference', value: status?.reference || (status ? `Saved in ${RESUME_TABLE}` : 'Not assigned yet') },
    { label: 'Resume file', value: status?.report?.fileName ?? draft.resume?.name ?? 'Not provided' },
    ...(status?.resumeFilePath ? [{ label: 'Storage path', value: status.resumeFilePath }] : []),
  ]
  return <dl className="grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-2">
    {rows.map(({ label, value }) => <div key={label} className={`min-w-0 ${label === 'Storage path' ? 'sm:col-span-2' : ''}`}><dt className="text-sm font-semibold text-brand">{label}</dt><dd className="mt-1 wrap-anywhere text-sm text-muted">{value}</dd></div>)}
  </dl>
}

const POLL_INTERVAL_MS = 2500
const STEP_ADVANCE_INTERVAL_MS = 3000
const COMPLETION_REDIRECT_DELAY_MS = 750
const ALL_STAGE_IDS = stages.map((stage) => stage.id)

function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function normalizeDbStatus(value: string | null | undefined): 'pending' | 'processing' | 'completed' | 'failed' {
  const normalized = (value ?? 'pending').trim().toLowerCase()
  if (normalized === 'completed' || normalized === 'failed' || normalized === 'processing') {
    return normalized
  }
  return 'pending'
}

function buildStatusFromRecord(
  record: ResumeAnalysisStatusRecord,
  previous: SubmissionStatus | undefined,
  draft: Draft,
  stepIndex: number,
): SubmissionStatus {
  const dbStatus = normalizeDbStatus(record.status)
  const email = record.candidate_email || previous?.email || draft.email.trim()
  const name = previous?.name || draft.name.trim()
  const base = {
    reference: String(record.id),
    resumeFilePath: previous?.resumeFilePath,
    reportUrl: record.report_url,
    name,
    email,
    report: previous?.report,
  }

  if (dbStatus === 'completed') {
    return {
      ...base,
      state: 'completed',
      confirmedStages: [...ALL_STAGE_IDS],
      currentStage: undefined,
      progress: 100,
      reportStatus: 'generated',
      emailStatus: 'sent',
    }
  }

  if (dbStatus === 'failed') {
    return {
      ...base,
      state: 'failed',
      confirmedStages: previous?.confirmedStages ?? ['submitted'],
      currentStage: undefined,
      progress: undefined,
      reportStatus: 'failed',
      emailStatus: 'failed',
      error: {
        message: record.error_message?.trim() || 'Your analysis could not be completed.',
        canRetry: false,
      },
    }
  }

  const clampedStep = Math.min(stages.length - 1, Math.max(1, stepIndex))
  const confirmedStages = stages.slice(0, clampedStep).map((stage) => stage.id)
  const currentStage = stages[clampedStep].id
  const progress = Math.min(92, Math.round((clampedStep / stages.length) * 100) + 8)

  return {
    ...base,
    state: 'processing',
    confirmedStages,
    currentStage,
    progress,
    reportStatus: 'pending',
    emailStatus: 'pending',
  }
}

function Processing({
  draft,
  submissionId,
  status,
  onStatusChange,
  onRetry,
  onReset,
  retrying = false,
}: {
  draft: Draft
  submissionId: string | null
  status?: SubmissionStatus
  onStatusChange: (next: SubmissionStatus) => void
  onRetry?: () => void
  onReset?: () => void
  retrying?: boolean
}) {
  const effectiveId = submissionId || status?.reference || null
  const matchingStatus = status && (!effectiveId || !status.reference || status.reference === effectiveId) ? status : undefined
  const [pollError, setPollError] = useState('')
  const [dbStatus, setDbStatus] = useState<'pending' | 'processing' | 'completed' | 'failed' | null>(() => {
    if (matchingStatus?.state === 'completed') return 'completed'
    if (matchingStatus?.state === 'failed') return 'failed'
    if (effectiveId) return matchingStatus?.state === 'processing' ? 'processing' : 'pending'
    return null
  })
  const [activeStepIndex, setActiveStepIndex] = useState(() => (matchingStatus?.state === 'completed' ? stages.length - 1 : 1))
  const latestRecordRef = useRef<ResumeAnalysisStatusRecord | null>(null)
  const statusRef = useRef<SubmissionStatus | undefined>(matchingStatus)
  const draftRef = useRef<Draft>(draft)
  const onStatusChangeRef = useRef(onStatusChange)
  const stepIndexRef = useRef(activeStepIndex)

  statusRef.current = matchingStatus
  draftRef.current = draft
  onStatusChangeRef.current = onStatusChange
  stepIndexRef.current = activeStepIndex

  useEffect(() => {
    latestRecordRef.current = null
    setPollError('')
    const currentStatus = statusRef.current
    if (!effectiveId) {
      setDbStatus(null)
      setActiveStepIndex(1)
      return
    }
    if (currentStatus?.reference === effectiveId && currentStatus.state === 'completed') {
      setDbStatus('completed')
      setActiveStepIndex(stages.length - 1)
      return
    }
    if (currentStatus?.reference === effectiveId && currentStatus.state === 'failed') {
      setDbStatus('failed')
      return
    }

    setDbStatus(currentStatus?.state === 'processing' ? 'processing' : 'pending')
    setActiveStepIndex(1)
    stepIndexRef.current = 1

    if (!isSupabaseConfigured) return

    let cancelled = false
    let inFlight = false
    let finished = false
    let pollTimer: number | undefined
    let stepTimer: number | undefined
    let redirectTimer: number | undefined

    const clearTimers = () => {
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer)
        pollTimer = undefined
      }
      if (stepTimer !== undefined) {
        window.clearInterval(stepTimer)
        stepTimer = undefined
      }
      if (redirectTimer !== undefined) {
        window.clearTimeout(redirectTimer)
        redirectTimer = undefined
      }
    }

    const pollOnce = async () => {
      if (cancelled || finished || inFlight) return
      inFlight = true
      try {
        const record = await fetchResumeAnalysisStatus(effectiveId)
        if (cancelled || finished) return

        latestRecordRef.current = record
        setPollError('')
        const nextDbStatus = normalizeDbStatus(record.status)
        setDbStatus(nextDbStatus)

        if (nextDbStatus === 'completed') {
          finished = true
          if (pollTimer !== undefined) {
            window.clearInterval(pollTimer)
            pollTimer = undefined
          }
          if (stepTimer !== undefined) {
            window.clearInterval(stepTimer)
            stepTimer = undefined
          }
          setActiveStepIndex(stages.length - 1)
          onStatusChangeRef.current(buildStatusFromRecord(record, statusRef.current, draftRef.current, stages.length - 1))
          redirectTimer = window.setTimeout(() => {
            if (!cancelled) {
              window.location.hash = `/completion?id=${encodeURIComponent(String(record.id))}`
            }
          }, COMPLETION_REDIRECT_DELAY_MS)
          return
        }

        if (nextDbStatus === 'failed') {
          finished = true
          if (pollTimer !== undefined) {
            window.clearInterval(pollTimer)
            pollTimer = undefined
          }
          if (stepTimer !== undefined) {
            window.clearInterval(stepTimer)
            stepTimer = undefined
          }
          onStatusChangeRef.current(buildStatusFromRecord(record, statusRef.current, draftRef.current, stepIndexRef.current))
          return
        }

        onStatusChangeRef.current(buildStatusFromRecord(record, statusRef.current, draftRef.current, stepIndexRef.current))
      } catch (err) {
        if (!cancelled && !finished) {
          setPollError(err instanceof Error ? err.message : 'Unable to check analysis status right now.')
        }
      } finally {
        inFlight = false
      }
    }

    stepTimer = window.setInterval(() => {
      if (cancelled || finished) return
      setActiveStepIndex((current) => {
        if (current >= stages.length - 1) return current
        const next = current + 1
        stepIndexRef.current = next
        if (latestRecordRef.current) {
          onStatusChangeRef.current(buildStatusFromRecord(latestRecordRef.current, statusRef.current, draftRef.current, next))
        }
        return next
      })
    }, STEP_ADVANCE_INTERVAL_MS)

    void pollOnce()
    pollTimer = window.setInterval(() => {
      void pollOnce()
    }, POLL_INTERVAL_MS)

    return () => {
      cancelled = true
      clearTimers()
    }
  }, [effectiveId])

  const hasTracking = Boolean(effectiveId && matchingStatus?.state !== 'failed')
  const isCompleted = matchingStatus?.state === 'completed' || dbStatus === 'completed'
  const isFailed = matchingStatus?.state === 'failed' || dbStatus === 'failed'
  const running = !isCompleted && !isFailed && (hasTracking || Boolean(matchingStatus && ['uploading', 'processing', 'generating_report', 'sending_email'].includes(matchingStatus.state)))
  const confirmedStages: readonly string[] = isCompleted
    ? ALL_STAGE_IDS
    : running
      ? stages.slice(0, activeStepIndex).map((stage) => stage.id)
      : matchingStatus?.confirmedStages ?? []
  const currentStageId = running ? stages[Math.min(stages.length - 1, activeStepIndex)].id : matchingStatus?.currentStage
  const progress = isCompleted
    ? 100
    : running
      ? Math.min(92, Math.round((activeStepIndex / stages.length) * 100) + 8)
      : typeof matchingStatus?.progress === 'number' && Number.isFinite(matchingStatus.progress)
        ? Math.min(100, Math.max(0, matchingStatus.progress))
        : undefined
  const completionHref = effectiveId ? `#/completion?id=${encodeURIComponent(effectiveId)}` : '#/completion'

  return <Workflow current={2} submissionId={effectiveId}><div className={`${card} p-5 sm:p-8`}>
    <span className="grid size-12 place-items-center rounded-xl bg-gold/25 text-brand"><Icon name={isCompleted ? 'check' : 'clock'} size={23} /></span><h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">{isCompleted ? 'Analysis Complete!' : running ? 'Your Resume Is Getting a Closer Look.' : isFailed ? 'Analysis Failed' : 'Resume Processing'}</h1>
    <p className="mb-5 mt-2 text-sm leading-relaxed text-muted">{isCompleted ? 'Your resume evaluation is complete. Redirecting to your summary…' : running ? 'Our AI system is analysing your resume and preparing your personalized evaluation report.' : isFailed ? 'Processing stopped before completion. Review the error details below.' : 'Follow the workflow from PDF submission to email delivery.'}</p>
    {!matchingStatus && !effectiveId && <Notice><strong>No submission yet.</strong> {draft.resume ? 'Your PDF is selected locally, but it hasn’t been uploaded.' : 'No PDF is selected.'} Analysis has not started.</Notice>}
    {running && !isSupabaseConfigured && <Notice><strong>Supabase not configured.</strong> {getSupabaseConfigError()}</Notice>}
    {running && isSupabaseConfigured && pollError && <div role="alert"><Notice><strong>Status check issue.</strong> {pollError} Retrying automatically…</Notice></div>}
    {isFailed && <div role="alert"><Notice><strong>Processing stopped.</strong> {matchingStatus?.error?.message ?? 'Your analysis could not be completed.'}</Notice></div>}
    <div className="mt-5"><SubmissionDetails draft={draft} status={matchingStatus ?? (effectiveId ? { reference: effectiveId, name: draft.name, email: draft.email, state: 'pending', confirmedStages: ['submitted'], reportStatus: 'pending', emailStatus: 'pending' } : undefined)} /></div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-brand"><span>Workflow progress</span><span className="flex items-center gap-2">{running && <span className="size-4 rounded-full border-2 border-silver border-t-brand motion-safe:animate-spin" />}{progress !== undefined ? `${progress}%` : isCompleted ? 'Completed' : isFailed ? 'Failed' : matchingStatus ? matchingStatus.state.replaceAll('_', ' ') : 'Not started'}</span></div>
    {(running || progress !== undefined) && <progress className="sr-only" aria-label="Workflow progress" value={progress} max={100} />}
    <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-silver">{progress !== undefined && <div className="h-full rounded-full bg-gold transition-[width] duration-500 ease-out" style={{ width: `${progress}%` }} />}</div>
    <ol className="my-6 grid gap-2.5">{stages.map(({ id, label, detail }, index) => {
      const completed = confirmedStages.includes(id)
      const current = running && currentStageId === id && !completed
      return <li aria-current={current ? 'step' : undefined} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 transition-colors duration-300 ${current ? 'border-gold bg-paper' : 'border-line'}`} key={id}><span className={`grid size-9 shrink-0 place-items-center rounded-lg font-display text-sm font-bold text-brand transition-colors duration-300 ${completed || current ? 'bg-gold/30' : 'bg-silver'}`}>{completed ? <Icon name="check" size={18} /> : `0${index + 1}`}</span><div className="min-w-36 flex-1"><p className="text-sm font-bold text-brand">{label}</p><p className="text-sm text-muted">{detail}</p></div><span className="rounded bg-paper px-2 py-1 text-xs font-semibold text-brand">{completed ? 'Confirmed' : current ? 'In progress' : isFailed ? 'Stopped' : matchingStatus || effectiveId ? 'Pending' : 'Not started'}</span></li>
    })}</ol>
    <div className="flex flex-wrap gap-3">
      {!matchingStatus && !effectiveId && <><a href="#/completion" className={primary}>Preview completion screen <Icon name="arrow" size={17} /></a><a href="#/submit" className={secondary}>Edit submission</a></>}
      {isCompleted && <a href={completionHref} className={primary}>View completion <Icon name="arrow" size={17} /></a>}
      {isFailed && <><a href="#/submit" onClick={onReset} className={primary}>Submit another resume <Icon name="arrow" size={17} /></a>{matchingStatus?.error?.canRetry && onRetry && <button type="button" onClick={onRetry} disabled={retrying} className={secondary}>{retrying ? 'Requesting retry…' : 'Retry processing'}</button>}</>}
    </div>
  </div></Workflow>
}

function Completion({
  draft,
  submissionId,
  status,
  onStatusChange,
  onReset,
  onOpenReport,
}: {
  draft: Draft
  submissionId: string | null
  status?: SubmissionStatus
  onStatusChange: (next: SubmissionStatus) => void
  onReset: () => void
  onOpenReport?: () => void
}) {
  const effectiveId = submissionId || status?.reference || null
  const matchingStatus = status && (!effectiveId || !status.reference || status.reference === effectiveId) ? status : undefined
  const [loadError, setLoadError] = useState('')
  const statusRef = useRef<SubmissionStatus | undefined>(matchingStatus)
  const draftRef = useRef<Draft>(draft)
  const onStatusChangeRef = useRef(onStatusChange)

  statusRef.current = matchingStatus
  draftRef.current = draft
  onStatusChangeRef.current = onStatusChange

  useEffect(() => {
    setLoadError('')
    if (!effectiveId || !isSupabaseConfigured) return
    if (statusRef.current?.reference === effectiveId && (statusRef.current.state === 'completed' || statusRef.current.state === 'failed')) return

    let cancelled = false
    void fetchResumeAnalysisStatus(effectiveId)
      .then((record) => {
        if (cancelled) return
        setLoadError('')
        const nextDbStatus = normalizeDbStatus(record.status)
        const stepIndex = nextDbStatus === 'completed' ? stages.length - 1 : 1
        onStatusChangeRef.current(buildStatusFromRecord(record, statusRef.current, draftRef.current, stepIndex))
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load completion status.')
        }
      })

    return () => {
      cancelled = true
    }
  }, [effectiveId])

  const ready = matchingStatus?.reportStatus === 'generated'
  const sent = matchingStatus?.emailStatus === 'sent'
  const isFailed = matchingStatus?.state === 'failed'
  const reportLink = safeHttpUrl(matchingStatus?.reportUrl)
  const inProgress = Boolean(matchingStatus && (matchingStatus.state === 'pending' || matchingStatus.state === 'processing') && !ready && !isFailed)
  return <Workflow current={3} submissionId={effectiveId}><div className={`${card} p-5 sm:p-8`}>
    <span className="grid size-12 place-items-center rounded-xl bg-gold/25 text-brand"><Icon name={ready ? 'check' : isFailed ? 'info' : 'mail'} size={24} /></span>
    <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">{ready ? 'Your Resume Analysis Is Ready!' : isFailed ? 'Analysis Failed' : inProgress ? 'Analysis Still In Progress' : 'Analysis Completion'}</h1><p className="mb-5 mt-2 text-sm leading-relaxed text-muted">{ready && sent ? 'Your resume has been successfully analysed. Your personalized evaluation report has been sent to your registered email address.' : ready ? 'Your report has been generated. Check the email delivery status below.' : isFailed ? 'Your analysis could not be completed. Review the error details below.' : inProgress ? 'Your submission is still being processed. Return to the processing view to monitor live status.' : 'This is where your report and email delivery status will appear after processing.'}</p>
    {!matchingStatus && !loadError && <Notice><strong>No submission completed.</strong> No analysis was completed and no email was sent.</Notice>}
    {loadError && <div role="alert"><Notice><strong>Could not load status.</strong> {loadError}</Notice></div>}
    {isFailed && <div role="alert"><Notice><strong>Processing stopped.</strong> {matchingStatus?.error?.message ?? 'Your analysis could not be completed.'}</Notice></div>}
    <div className="my-5"><SubmissionDetails draft={draft} status={matchingStatus} /></div>
    <dl className="mb-6 grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2"><div><dt className="text-sm font-bold text-brand">Report generation</dt><dd className="mt-1 text-sm text-muted">{ready ? 'Generated' : matchingStatus?.reportStatus === 'failed' ? 'Failed' : inProgress ? 'In progress' : 'Not generated'}</dd></div><div><dt className="text-sm font-bold text-brand">Email delivery</dt><dd className="mt-1 text-sm text-muted">{sent ? 'Sent' : matchingStatus?.emailStatus === 'failed' ? 'Delivery failed' : inProgress ? 'Pending' : 'Not sent'}</dd></div></dl>
    <div className="flex flex-wrap gap-3"><a href="#/submit" onClick={onReset} className={primary}>Analyze Another Resume <Icon name="arrow" size={17} /></a>{reportLink && <a href={reportLink} target="_blank" rel="noopener noreferrer" className={secondary}>View PDF Report</a>}{inProgress && effectiveId && <a href={`#/processing?id=${encodeURIComponent(effectiveId)}`} className={secondary}>Back to Processing</a>}<a href="#/" className={secondary}>Back to Home</a>{ready && onOpenReport && <button type="button" className={secondary} onClick={onOpenReport}>View Your Report</button>}{!matchingStatus && !effectiveId && <a href="#/results" className={secondary}>View Sample Report</a>}</div>
  </div></Workflow>
}

function Results({ sample = false, status }: { sample?: boolean; status?: SubmissionStatus }) {
  const report = sample ? previewReport : status?.report
  const date = report?.analyzedAt ? new Date(report.analyzedAt) : undefined
  const feedback = report ? [
    { title: 'Strengths', icon: 'check', points: report.strengths },
    { title: 'Areas for Improvement', icon: 'target', points: report.improvements },
    { title: 'Recommendations', icon: 'bulb', points: report.recommendations },
  ] as const : []
  return <div className="h-full bg-paper"><div className={`${shell} pb-16 pt-7 sm:pt-10`}>
    <a href="#/" className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-muted hover:text-brand"><Icon name="left" size={17} /> Back to home</a>
    <div className="mb-5 mt-4 flex flex-wrap items-end justify-between gap-4"><div><p className={caption}>{sample ? 'Sample report' : 'Your report'}</p><h1 className="mt-2 text-4xl font-bold tracking-[-0.055em] sm:text-5xl">Resume Analysis</h1></div><a href="#/submit" className={primary}>Analyze My Resume <Icon name="arrow" size={17} /></a></div>
    {sample && <Notice>Illustrative content for a fictional resume. No AI evaluation ran and no score was generated.</Notice>}
    {!report ? <div className={`${card} mt-6 p-6`}><h2 className="text-xl font-bold">No structured report available</h2><p className="mt-2 text-sm leading-relaxed text-muted">If the workflow only provides a PDF, the written report won’t appear in this dashboard.</p><a href="#/results" className={`${secondary} mt-4`}>Explore the Sample Report</a></div> : <>
      <div className="mt-6 grid gap-4 lg:grid-cols-[.9fr_1.1fr]">
        <section className={`${card} p-5 sm:p-6`}><h2 className="text-xl font-bold">Overall Resume Score</h2><div className="mt-4 flex flex-wrap items-center gap-5"><ScoreRing value={report.score?.value} scale={report.score?.scale} /><div className="min-w-36 flex-1"><p className="font-bold text-brand">{report.score ? 'Workflow evaluation' : 'Score unavailable'}</p><p className="mt-1 text-sm leading-relaxed text-muted">{sample ? 'The sample does not include a numeric score.' : 'A score is shown only when the analysis returns one.'}</p></div></div></section>
        <section className={`${card} p-5 sm:p-6`}><h2 className="mb-4 text-xl font-bold">Report Details</h2><dl className="grid gap-4 sm:grid-cols-2">
          {[{ label: 'Resume file', value: report.fileName }, { label: 'Target role', value: report.role || 'Not specified' }, { label: 'Analysis date', value: date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString() : 'Not available' }, { label: 'Report status', value: sample ? 'Illustrative sample' : status?.reportStatus ?? 'Unknown' }].map(({ label, value }) => <div key={label} className="min-w-0 border-t border-line pt-2"><dt className="text-sm font-semibold text-brand">{label}</dt><dd className="mt-1 wrap-anywhere text-sm text-muted">{value}</dd></div>)}
        </dl></section>
      </div>
      {report.skills.length > 0 && <section className={`${card} mt-4 p-5 sm:p-6`}><h2 className="mb-4 text-xl font-bold">Identified Skills</h2><SkillTags skills={report.skills} /></section>}
      {report.evaluations.length > 0 && <div className="mt-4 grid gap-4 md:grid-cols-2">{report.evaluations.map(({ title, body, score }) => <section className={`${card} p-5 sm:p-6`} key={title}><h2 className="text-xl font-bold">{title}</h2>{score && <p className="mt-2 text-sm font-semibold text-brand">{score.value} / {score.scale}</p>}<p className="mt-2 text-sm leading-relaxed text-muted">{body}</p></section>)}</div>}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">{feedback.filter(({ points }) => points.length > 0).map(({ title, icon, points }) => <section className={`${card} p-5 sm:p-6`} key={title}><span className="grid size-10 place-items-center rounded-lg bg-gold/25 text-brand"><Icon name={icon} /></span><h2 className="mt-4 text-xl font-bold">{title}</h2><ul className="mt-3 grid list-disc gap-3 pl-5 text-sm leading-relaxed text-muted marker:text-brand">{points.map((point) => <li key={point}>{point}</li>)}</ul></section>)}</div>
    </>}
  </div></div>
}

function Footer() {
  return <footer className="border-t border-line bg-white"><div className={`${shell} py-6`}>
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><Brand /><nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5">{[['About', '#/about'], ['Features', '#/features'], ['Privacy Policy', '#/privacy'], ['Contact', '#/contact']].map(([label, href]) => <a key={href} href={href} className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-brand hover:underline">{label}</a>)}</nav></div>
    <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-line pt-4 text-sm text-muted"><p>See Your Resume Through the Eyes of AI.</p><p>© {new Date().getFullYear()} CareerLens AI</p></div>
  </div></footer>
}

function InfoPage({ contact }: { contact: boolean }) {
  return <div className="h-full bg-paper"><div className={`${shell} py-14 sm:py-20`}><div className={`${card} mx-auto max-w-2xl p-6 sm:p-8`}>
    <p className={caption}>CareerLens AI</p><h1 className="mt-2 text-4xl font-bold tracking-tight">{contact ? 'Contact' : 'Privacy Policy'}</h1>
    <p className="mt-4 text-base leading-relaxed text-muted">{contact ? 'A support address hasn’t been configured yet. If you’re testing CareerLens AI, send feedback to the person who shared this build with you.' : isSupabaseConfigured ? `When you submit the form, your PDF is uploaded to the private Supabase Storage bucket (${RESUME_BUCKET}) and your name, email, target role, and storage path are saved in public.${RESUME_TABLE}. Automated analysis and email delivery are not connected yet.` : 'Supabase is not configured in this build, so submission details and selected PDFs stay in the active tab’s memory and are not uploaded.'}</p>
    <a href="#/" className={`${secondary} mt-6`}><Icon name="left" size={17} /> Back to Home</a>
  </div></div></div>
}

function parseHashRoute(): { path: string; id: string | null } {
  const raw = window.location.hash.slice(1) || '/'
  const queryIndex = raw.indexOf('?')
  const path = queryIndex === -1 ? raw : raw.slice(0, queryIndex) || '/'
  const params = new URLSearchParams(queryIndex === -1 ? '' : raw.slice(queryIndex + 1))
  const id = params.get('id')?.trim() || null
  return { path, id }
}

export default function App() {
  const [locationState, setLocationState] = useState(parseHashRoute)
  const route = locationState.path
  const routeId = locationState.id
  const [draft, setDraft] = useState(blankDraft)
  const [submission, setSubmission] = useState<SubmissionStatus | undefined>(undefined)
  const main = useRef<HTMLElement>(null)
  const resetSubmission = () => {
    setDraft(blankDraft)
    setSubmission(undefined)
  }
  useEffect(() => {
    const onHash = () => setLocationState(parseHashRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    const section = route === '/features' || route === '/how-it-works' || route === '/about'
    const titles: Record<string, string> = { '/submit': 'Submit a Resume', '/processing': 'Submission Status', '/completion': 'Completion Status', '/results': 'Sample Report', '/report': 'Your Report', '/privacy': 'Privacy Policy', '/contact': 'Contact' }
    document.title = titles[route] ? `${titles[route]} | CareerLens AI` : 'CareerLens AI — See Your Resume Through the Eyes of AI'
    if (section) {
      const target = document.getElementById(route.slice(1))
      target?.scrollIntoView()
      target?.focus({ preventScroll: true })
    } else {
      window.scrollTo(0, 0)
      if (route !== '/') main.current?.focus({ preventScroll: true })
    }
  }, [route])
  return <div className="flex min-h-screen flex-col">
    <a href="#main-content" onClick={(event) => { event.preventDefault(); main.current?.focus() }} className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-40 focus:rounded-lg focus:bg-white focus:p-3">Skip to content</a>
    <Header route={route} />
    <main id="main-content" tabIndex={-1} ref={main} className="flex-1 outline-none">
      {route === '/submit' ? <Submission draft={draft} setDraft={setDraft} onSubmitted={setSubmission} /> : route === '/processing' ? <Processing draft={draft} submissionId={routeId} status={submission} onStatusChange={setSubmission} onReset={resetSubmission} /> : route === '/completion' ? <Completion draft={draft} submissionId={routeId} status={submission} onStatusChange={setSubmission} onReset={resetSubmission} /> : route === '/results' ? <Results sample /> : route === '/report' ? <Results status={submission} /> : route === '/privacy' || route === '/contact' ? <InfoPage contact={route === '/contact'} /> : <Landing />}
    </main>
    <Footer />
  </div>
}
