import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, CalendarDays,
  Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList,
  Copy, Download, ExternalLink, FileText, Globe2, LayoutDashboard, Link2, LoaderCircle,
  LogOut, Mail, MapPin, Menu, Plus, Search, Settings2, Sparkles, Ticket, Trash2,
  Users, X
} from "lucide-react";
import { Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";

const api = async (path, options = {}) => {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body && !isFormData ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
};

const uploadImage = async (file) => {
  const body = new FormData();
  body.append("image", file);
  return api("/uploads/image", { method: "POST", body });
};

const dateLabel = (value, options = { month: "short", day: "numeric", year: "numeric" }) => {
  if (!value) return "Date to be announced";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, options);
};

const dayBefore = (value) => {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

const fullName = (participant = {}, fields = []) => {
  const nameField = fields.find((field) => /name/i.test(field.label) && !/(company|organization|school)/i.test(field.label));
  return participant.full_name || participant.name || participant["full-name"]
    || (nameField && participant[nameField.id]) || "Participant";
};

const newField = (id, label, type, required = false) => ({ id, label, type, required, options: [] });
const initialForm = () => [
  newField("full_name", "Full name", "text", true),
  newField("email", "Email address", "email", true)
];
const initialTickets = () => [
  { id: "general", name: "General admission", description: "", quantity: 100 }
];
const initialEvent = (organization) => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  const eventDate = date.toISOString().slice(0, 10);
  return {
    name: "", description: "", category: "Community", eventDate,
    startTime: "", endTime: "", venue: "", mode: "In person",
    organizerName: organization?.name || "", contactEmail: organization?.email || "",
    status: "draft", page: {
      headline: "A gathering worth showing up for.", subtitle: "Good ideas are better together.",
      about: "", highlights: ["Thoughtful conversations", "Meet your community"],
      sections: ["about", "schedule", "speakers", "venue", "faq", "contact"],
      sectionContent: {
        about: { heading: "Come as you are. Leave with a little more.", body: "" },
        schedule: { heading: "A little rhythm to the day.", body: "" },
        speakers: { heading: "Who you’ll meet.", body: "" },
        sponsors: { heading: "A few friends of the gathering.", body: "" },
        venue: { heading: "WHERE WE’LL BE", body: "" },
        faq: { heading: "Good questions, good to know.", body: "" },
        contact: { heading: "Wondering about something?", body: "Our door is always open." }
      },
      accent: "#c5f277", bannerUrl: "", logoUrl: organization?.logoUrl || "", font: "modern"
    },
    fields: initialForm(), tickets: initialTickets(), registrationStart: "",
    registrationEnd: dayBefore(eventDate),
    capacity: 100
  };
};

function App() {
  const [organization, setOrganization] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    api("/auth/me")
      .then(({ organization: current }) => setOrganization(current))
      .catch(() => setOrganization(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const signOut = async () => {
    await api("/auth/logout", { method: "POST" });
    setOrganization(null);
  };

  if (authLoading) return <div className="screen-loader"><LoaderCircle className="spin" size={24} /></div>;

  return (
    <Routes>
      <Route path="/event/:slug" element={<PublicEvent />} />
      <Route path="/" element={organization ? <DashboardLayout organization={organization} onSignOut={signOut}><DashboardPage /></DashboardLayout> : <AuthPage onAuthenticated={setOrganization} />} />
      <Route path="/login" element={organization ? <Navigate to="/" replace /> : <AuthPage onAuthenticated={setOrganization} />} />
      <Route path="/signup" element={organization ? <Navigate to="/" replace /> : <AuthPage onAuthenticated={setOrganization} initialMode="signup" />} />
      <Route path="/events" element={<Protected organization={organization}><DashboardLayout organization={organization} onSignOut={signOut}><EventsPage /></DashboardLayout></Protected>} />
      <Route path="/events/new" element={<Protected organization={organization}><DashboardLayout organization={organization} onSignOut={signOut}><EventEditor organization={organization} /></DashboardLayout></Protected>} />
      <Route path="/events/:eventId/edit" element={<Protected organization={organization}><DashboardLayout organization={organization} onSignOut={signOut}><EventEditor organization={organization} /></DashboardLayout></Protected>} />
      <Route path="/events/:eventId" element={<Protected organization={organization}><DashboardLayout organization={organization} onSignOut={signOut}><EventManagement /></DashboardLayout></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Protected({ organization, children }) {
  return organization ? children : <Navigate to="/login" replace />;
}

function AuthPage({ onAuthenticated, initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "", description: "", logoUrl: ""
  });
  const navigate = useNavigate();

  useEffect(() => setMode(initialMode), [initialMode]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { organization } = await api(`/auth/${mode === "signup" ? "signup" : "login"}`, {
        method: "POST",
        body: JSON.stringify(form)
      });
      onAuthenticated(organization);
      navigate("/");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const tryDemo = async () => {
    setForm({ ...form, email: "hello@northstar.events", password: "EventForge2026!" });
    setBusy(true);
    setError("");
    try {
      const { organization } = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "hello@northstar.events", password: "EventForge2026!" })
      });
      onAuthenticated(organization);
      navigate("/");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <main className="auth-page">
      <section className="auth-aside">
        <Link className="brand brand-light" to="/"><span className="brand-mark"><Sparkles size={18} /></span> eventforge</Link>
        <div className="auth-aside-copy">
          <div className="eyebrow eyebrow-light"><span className="eyebrow-dot" /> YOUR NEXT GOOD THING STARTS HERE</div>
          <h1>Make a little<br />room for <em>magic.</em></h1>
          <p>Bring your people together. We’ll take care of the details.</p>
        </div>
        <div className="auth-aside-foot"><div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>+</span></div><span>Made for people who bring people together.</span></div>
      </section>
      <section className="auth-main">
        <Link className="brand brand-mobile" to="/"><span className="brand-mark"><Sparkles size={18} /></span> eventforge</Link>
        <div className="auth-form-wrap">
          <div className="auth-kicker">{mode === "signup" ? "YOUR OWN LITTLE CORNER OF THE INTERNET" : "WELCOME BACK"}</div>
          <h2>{mode === "signup" ? "Start something good." : "Good to see you."}</h2>
          <p className="muted">{mode === "signup" ? "Set up your organization and make your first event." : "Sign in to pick up where you left off."}</p>
          <form className="form-stack auth-form" onSubmit={submit}>
            {mode === "signup" && <>
              <label>Organization name<input value={form.name} onChange={change("name")} placeholder="e.g. Studio North" autoComplete="organization" required /></label>
              <div className="form-row">
                <label>Email address<input type="email" value={form.email} onChange={change("email")} placeholder="you@organization.com" autoComplete="email" required /></label>
                <label>Phone number<input type="tel" value={form.phone} onChange={change("phone")} placeholder="+1 555 0100" autoComplete="tel" required /></label>
              </div>
              <label>Organization logo URL <span className="input-hint">Optional — you can add a public image link.</span><input type="url" value={form.logoUrl} onChange={change("logoUrl")} placeholder="https://your-site.com/logo.png" /></label>
              <label>A little about your organization<textarea rows="3" maxLength={500} value={form.description} onChange={change("description")} placeholder="What brings your community together?" /></label>
            </>}
            {mode === "login" && <label>Email address<input type="email" value={form.email} onChange={change("email")} placeholder="you@organization.com" autoComplete="email" required /></label>}
            <label>Password<input type="password" value={form.password} onChange={change("password")} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : undefined} required /></label>
            {error && <div className="inline-error" role="alert">{error}</div>}
            <button className="button button-dark button-full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : null}{mode === "signup" ? "Create your account" : "Sign in"}<ArrowRight size={17} /></button>
          </form>
          {mode === "login" && <button className="demo-link" onClick={tryDemo} disabled={busy}>Try the demo workspace <ArrowUpRight size={14} /></button>}
          <div className="auth-toggle">{mode === "signup" ? "Already have an account?" : "New around here?"} <button onClick={() => { setError(""); setMode(mode === "signup" ? "login" : "signup"); }}>{mode === "signup" ? "Sign in" : "Create an account"}</button></div>
          <div className="auth-terms">By continuing, you agree to keep things kind and your data yours.</div>
        </div>
      </section>
    </main>
  );
}

function DashboardLayout({ organization, onSignOut, children }) {
  const [mobileNav, setMobileNav] = useState(false);
  const location = window.location.pathname;
  const active = location.startsWith("/events") ? "events" : "home";

  return (
    <div className="app-shell">
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <Link className="brand" to="/"><span className="brand-mark"><Sparkles size={17} /></span> eventforge</Link>
          <button className="icon-button mobile-nav-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-switch"><span className="workspace-avatar">{organization.name.slice(0, 1).toUpperCase()}</span><span className="workspace-name">{organization.name}<small>Organization</small></span><ChevronDown size={15} /></div>
        <div className="nav-section-label">MENU</div>
        <nav className="side-nav">
          <Link className={active === "home" ? "nav-link nav-link-active" : "nav-link"} to="/" onClick={() => setMobileNav(false)}><LayoutDashboard size={17} />Overview</Link>
          <Link className={active === "events" ? "nav-link nav-link-active" : "nav-link"} to="/events" onClick={() => setMobileNav(false)}><CalendarDays size={17} />Your events</Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><div className="help-icon"><CircleHelp size={17} /></div><strong>Need a hand?</strong><span>Good events start with a good plan.</span><Link to="/events/new">Create your first event <ArrowRight size={13} /></Link></div>
          <div className="profile-row"><div className="profile-avatar">{organization.name.slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{organization.name}</strong><span>{organization.email}</span></div><button className="icon-button logout-button" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button></div>
        </div>
      </aside>
      <main className="main-panel">
        <header className="topbar"><button className="icon-button mobile-nav-trigger" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={19} /></button><div className="breadcrumb">Workspace <ChevronRight size={14} /> <span>{active === "events" ? "Your events" : "Overview"}</span></div><div className="topbar-right"><span className="live-dot" /> All changes saved <span className="topbar-divider" /><div className="topbar-avatar">{organization.name.slice(0, 1).toUpperCase()}</div></div></header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api("/dashboard").then(setData).catch((requestError) => setError(requestError.message)), []);
  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <PageLoading />;

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = data.events.filter((event) => event.eventDate >= today).slice(0, 3);
  const past = data.events.filter((event) => event.eventDate < today).slice(0, 3);
  const eventsTotal = data.stats.events;

  return <>
    <div className="page-heading heading-with-action">
      <div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR CREATIVE CORNER</div><h1>A good day to make <em>something happen.</em></h1><p>Here’s the little picture of what’s happening with your events.</p></div>
      <Link to="/events/new" className="button button-dark"><Plus size={17} /> Create an event</Link>
    </div>
    <section className="stats-grid">
      <StatCard label="Total events" value={data.stats.events} caption="All your gatherings, in one place" icon={CalendarDays} color="peach" />
      <StatCard label="Active events" value={data.stats.activeEvents} caption="Out in the world right now" icon={Globe2} color="sage" />
      <StatCard label="Registrations" value={data.stats.registrations} caption="People who said, “I’m in”" icon={Users} color="lavender" />
    </section>
    <div className="dashboard-columns">
      <section className="panel upcoming-panel">
        <div className="panel-heading"><div><span className="panel-overline">ON THE HORIZON</span><h2>Coming up</h2></div><Link to="/events" className="text-link">All events <ArrowRight size={14} /></Link></div>
        {upcoming.length ? <div className="upcoming-list">{upcoming.map((event) => <EventRow key={event.id} event={event} />)}</div> : <EmptyState title="A little quiet here." text={eventsTotal ? "No upcoming events on the calendar." : "Your first event is one good idea away."} action={<Link className="button button-light button-small" to="/events/new"><Plus size={15} /> Create an event</Link>} />}
        {upcoming.length > 0 && <Link className="subtle-create" to="/events/new"><span><Plus size={15} /></span> There’s always room for one more <ArrowRight size={15} /></Link>}
      </section>
      <section className="panel recent-panel">
        <div className="panel-heading"><div><span className="panel-overline">FRESH OFF THE PRESS</span><h2>Recent registrations</h2></div><div className="panel-heading-icon"><Users size={17} /></div></div>
        {data.recent.length ? <div className="recent-list">{data.recent.map((person) => <div className="recent-row" key={person.id}><div className="person-avatar">{fullName({ name: person.name }).slice(0, 1).toUpperCase()}</div><div className="recent-info"><strong>{person.name}</strong><span>{person.eventName}</span></div><span className="recent-date">{dateLabel(person.createdAt.slice(0, 10), { month: "short", day: "numeric" })}</span></div>)}</div> : <EmptyState title="Your guest list starts here." text="Once someone registers, you’ll see them here." />}
        <div className="recent-note"><span className="tiny-sparkle">✳</span> A little community is taking shape.</div>
      </section>
    </div>
    <section className="panel past-events-panel">
      <div className="panel-heading"><div><span className="panel-overline">GOOD TIMES, KEPT CLOSE</span><h2>Past events</h2></div><Link to="/events" className="text-link">All events <ArrowRight size={14} /></Link></div>
      {past.length ? <div className="upcoming-list">{past.map((event) => <EventRow key={event.id} event={event} />)}</div> : <EmptyState title="Your story is just beginning." text="Past events will find a home here after their date has passed." />}
    </section>
    <div className="tip-banner"><span className="tip-star"><Sparkles size={20} /></span><div><strong>Every great event starts somewhere.</strong><span>A clear page, a little personality, and a reason to show up.</span></div><Link to="/events/new">Let’s make one <ArrowRight size={15} /></Link></div>
  </>;
}

function StatCard({ label, value, caption, icon: Icon, color }) {
  return <article className="stat-card"><div className="stat-card-top"><span>{label}</span><span className={`stat-icon stat-${color}`}><Icon size={17} /></span></div><div className="stat-number">{value.toLocaleString()}</div><div className="stat-caption">{caption}</div><div className={`stat-accent stat-accent-${color}`} /></article>;
}

function EventRow({ event }) {
  const date = new Date(`${event.eventDate}T12:00:00`);
  return <Link className="event-row" to={`/events/${event.id}`}><div className="date-tile"><span>{Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</span><strong>{Number.isNaN(date.getTime()) ? "—" : date.getDate()}</strong></div><div className="event-row-copy"><strong>{event.name || "Untitled event"}</strong><span><MapPin size={13} /> {event.venue || event.mode} <i /> <Users size={13} /> {event.registrationCount} going</span></div><span className={`status-pill status-${event.status}`}>{event.status}</span><ArrowUpRight className="event-row-arrow" size={16} /></Link>;
}

function EventsPage() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const navigate = useNavigate();
  const load = useCallback(() => api("/events").then(({ events: result }) => setEvents(result)).catch((requestError) => setError(requestError.message)), []);
  useEffect(() => { load(); }, [load]);
  const filtered = (events || []).filter((event) => (filter === "all" || event.status === filter) && event.name.toLowerCase().includes(query.toLowerCase()));

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!events) return <PageLoading />;

  return <>
    <div className="page-heading heading-with-action"><div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR GATHERINGS</div><h1>Events, big and <em>little.</em></h1><p>All the things you’re bringing into the world.</p></div><Link className="button button-dark" to="/events/new"><Plus size={17} /> Create an event</Link></div>
    <div className="event-toolbar"><div className="filter-tabs">{["all", "published", "draft", "closed"].map((item) => <button key={item} className={filter === item ? "filter-tab filter-active" : "filter-tab"} onClick={() => setFilter(item)}>{item === "all" ? "All events" : item[0].toUpperCase() + item.slice(1)}<span>{item === "all" ? events.length : events.filter((event) => event.status === item).length}</span></button>)}</div><label className="search-field"><Search size={16} /><input placeholder="Find an event" value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>⌘ K</kbd></label></div>
    {filtered.length ? <div className="events-grid">{filtered.map((event) => <EventCard key={event.id} event={event} />)}</div> : <EmptyState title={events.length ? "No events found." : "Your next big thing starts here."} text={events.length ? "Try a different search or status filter." : "Create an event and give your people something to look forward to."} action={!events.length && <Link to="/events/new" className="button button-dark"><Plus size={16} /> Create your first event</Link>} />}
  </>;
}

function EventCard({ event }) {
  const [copied, setCopied] = useState(false);
  const date = new Date(`${event.eventDate}T12:00:00`);
  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/event/${event.slug}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  return <article className="event-card">
    <div className="event-card-image" style={{ backgroundImage: event.page.bannerUrl ? `linear-gradient(180deg,rgba(20,32,24,.02),rgba(20,32,24,.24)),url("${event.page.bannerUrl}")` : undefined }}>
      {!event.page.bannerUrl && <div className="event-card-art"><span>{date.toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</span><strong>{Number.isNaN(date.getTime()) ? "—" : date.getDate()}</strong><i /><span>{event.category}</span></div>}
      <span className={`status-pill status-${event.status}`}>{event.status}</span>
      <button className="copy-link-button" onClick={copyLink} title="Copy public event link"><Link2 size={15} />{copied ? "Copied" : "Copy link"}</button>
    </div>
    <div className="event-card-body"><div className="event-card-category">{event.category} <span>·</span> {event.mode}</div><Link to={`/events/${event.id}`} className="event-card-title">{event.name || "Untitled event"}</Link><div className="event-card-date"><CalendarDays size={14} /> {dateLabel(event.eventDate)}</div><div className="event-card-footer"><span><Users size={15} /> <strong>{event.registrationCount}</strong> registered</span><Link to={`/events/${event.id}`} aria-label={`Manage ${event.name}`}><ArrowUpRight size={17} /></Link></div></div>
  </article>;
}

const STEPS = [
  { id: "basics", label: "The essentials", icon: CalendarDays },
  { id: "page", label: "Your event page", icon: FileText },
  { id: "form", label: "Guest details", icon: ClipboardList },
  { id: "tickets", label: "Tickets & seats", icon: Ticket }
];

function EventEditor({ organization }) {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(eventId);
  const [event, setEvent] = useState(() => initialEvent(organization));
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState("");
  const [step, setStep] = useState("basics");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    api(`/events/${eventId}`)
      .then(({ event: data }) => {
        const latestRegistrationDate = dayBefore(data.eventDate);
        setEvent({
          ...data,
          registrationStart: data.registrationStart > latestRegistrationDate ? "" : data.registrationStart,
          registrationEnd: !data.registrationEnd || data.registrationEnd > latestRegistrationDate
            ? latestRegistrationDate
            : data.registrationEnd
        });
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [eventId]);

  const update = (key, value) => setEvent((current) => ({ ...current, [key]: value }));
  const updatePage = (key, value) => setEvent((current) => ({ ...current, page: { ...current.page, [key]: value } }));
  const currentStepIndex = STEPS.findIndex((item) => item.id === step);
  const submit = async (status) => {
    const requiredFields = [
      [event.name.trim().length >= 3, "Enter an event name with at least 3 characters."],
      [Boolean(event.description.trim()), "Tell guests what your event is about."],
      [Boolean(event.eventDate), "Choose an event date."],
      [Boolean(event.startTime), "Choose a start time."],
      [Boolean(event.endTime), "Choose an end time."],
      [Boolean(event.organizerName.trim()), "Enter an organizer name."],
      [/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(event.contactEmail.trim()), "Enter a valid contact email."]
    ];
    const missingField = requiredFields.find(([isValid]) => !isValid);
    if (missingField) {
      setError(missingField[1]);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body = { ...event, status };
      await api(isEditing ? `/events/${eventId}` : "/events", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(body)
      });
      navigate("/events", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const goTo = (direction) => setStep(STEPS[Math.max(0, Math.min(STEPS.length - 1, currentStepIndex + direction))].id);

  if (loading) return <PageLoading />;
  if (error && !event.name && isEditing) return <ErrorState message={error} onRetry={() => window.location.reload()} />;

  return <>
    <div className="editor-top"><button className="back-link" onClick={() => navigate(isEditing ? `/events/${eventId}` : "/events")}><ArrowLeft size={16} /> Back to {isEditing ? "event" : "events"}</button></div>
    <div className="page-heading editor-heading"><div className="eyebrow"><span className="eyebrow-dot" /> A LITTLE SOMETHING TO LOOK FORWARD TO</div><h1>{isEditing ? "Make it even more " : "Let’s make it "}<em>memorable.</em></h1><p>A few details, a page with personality, and the right people in the room.</p></div>
    <div className="editor-layout">
      <div className="editor-main">
        <div className="editor-stepper">{STEPS.map((item, index) => {
          const Icon = item.icon;
          return <button key={item.id} className={`step-button ${step === item.id ? "step-current" : ""} ${currentStepIndex > index ? "step-done" : ""}`} onClick={() => setStep(item.id)}><span className="step-count">{currentStepIndex > index ? <Check size={14} /> : <Icon size={15} />}</span><span><small>STEP {index + 1}</small><strong>{item.label}</strong></span></button>;
        })}</div>
        <section className="editor-card">
          {step === "basics" && <BasicsEditor event={event} update={update} />}
          {step === "page" && <PageEditor event={event} updatePage={updatePage} />}
          {step === "form" && <FormEditor event={event} update={update} />}
          {step === "tickets" && <TicketsEditor event={event} update={update} />}
          {error && <div className="inline-error editor-error" role="alert">{error}</div>}
          <div className="editor-card-footer"><button className="button button-quiet" onClick={() => goTo(-1)} disabled={step === STEPS[0].id}><ChevronLeft size={16} /> Previous</button><div className="footer-actions">{step !== STEPS[STEPS.length - 1].id && <button className="button button-light" onClick={() => goTo(1)}>Next step <ChevronRight size={16} /></button>}<button className="button button-dark" onClick={() => submit(event.status)} disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}{event.status === "draft" ? "Save as draft" : "Save changes"}</button>{step === STEPS[STEPS.length - 1].id && <button className={`button ${event.status === "published" ? "button-light" : "button-green"}`} onClick={() => submit(event.status === "published" ? "closed" : "published")} disabled={saving}>{event.status === "published" ? <X size={15} /> : <Globe2 size={16} />}{event.status === "draft" ? "Publish event" : event.status === "published" ? "Close registrations" : "Reopen registrations"}</button>}</div></div>
        </section>
      </div>
      <EventPreview event={event} />
    </div>
  </>;
}

function BasicsEditor({ event, update }) {
  return <div className="builder-section"><div className="builder-heading"><span className="builder-icon icon-peach"><CalendarDays size={18} /></span><div><h2>The essentials</h2><p>Set the scene: what, when, where, and who’s behind it.</p></div></div>
    <div className="form-stack builder-form"><label>Event name *<span className="input-hint">Make it easy to remember.</span><input value={event.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Sunday in the garden" minLength={3} maxLength={120} required /></label>
      <label>What’s it about? *<textarea rows="3" minLength={1} maxLength={3000} value={event.description} onChange={(e) => update("description", e.target.value)} placeholder="A short introduction to your gathering..." required /></label>
      <div className="form-row"><label>Category<select value={event.category} onChange={(e) => update("category", e.target.value)}>{["Community", "Technology", "Design", "Business", "Education", "Arts & culture", "Wellness", "Other"].map((item) => <option key={item}>{item}</option>)}</select></label><label>Format<select value={event.mode} onChange={(e) => update("mode", e.target.value)}><option>In person</option><option>Online</option><option>Hybrid</option></select></label></div>
      <div className="form-row"><label>Date *<input type="date" value={event.eventDate} onChange={(e) => { const value = e.target.value; const latestRegistrationDate = dayBefore(value); update("eventDate", value); update("registrationEnd", latestRegistrationDate); if (event.registrationStart > latestRegistrationDate) update("registrationStart", ""); }} required /></label><div className="form-row form-row-nested"><label>Starts *<input type="time" value={event.startTime} onChange={(e) => update("startTime", e.target.value)} required /></label><label>Ends *<input type="time" value={event.endTime} onChange={(e) => update("endTime", e.target.value)} required /></label></div></div>
      <label>Venue or event link<input value={event.venue} onChange={(e) => update("venue", e.target.value)} placeholder={event.mode === "Online" ? "https://your-event-link.com" : "A place people will love"} /></label>
      <div className="form-row"><label>Organizer name *<input value={event.organizerName} onChange={(e) => update("organizerName", e.target.value)} placeholder="Your organization" required /></label><label>Contact email *<input type="email" value={event.contactEmail} onChange={(e) => update("contactEmail", e.target.value)} placeholder="hello@you.com" required /></label></div>
    </div></div>;
}

const SECTION_LABELS = {
  about: "About the event", schedule: "Event schedule", speakers: "Speakers & guests",
  sponsors: "Sponsors", venue: "Venue details", faq: "FAQs", contact: "Contact information"
};

const SECTION_DEFAULT_CONTENT = {
  about: { heading: "Come as you are. Leave with a little more.", hint: "The about text above is used for this section." },
  schedule: { heading: "A little rhythm to the day.", hint: "Add schedule notes or session details." },
  speakers: { heading: "Who you’ll meet.", hint: "Introduce your speakers and guests." },
  sponsors: { heading: "A few friends of the gathering.", hint: "Share sponsor names or acknowledgements." },
  venue: { heading: "WHERE WE’LL BE", hint: "Add access, parking or venue guidance." },
  faq: { heading: "Good questions, good to know.", hint: "Add answers or event-specific FAQs." },
  contact: { heading: "Wondering about something?", hint: "Tell guests how to get in touch." }
};

function PageEditor({ event, updatePage }) {
  const page = event.page;
  const [highlight, setHighlight] = useState("");
  const moveSection = (index, direction) => {
    const items = [...page.sections];
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    updatePage("sections", items);
  };
  const addHighlight = () => {
    if (!highlight.trim() || page.highlights.length >= 12) return;
    updatePage("highlights", [...page.highlights, highlight.trim()]);
    setHighlight("");
  };
  const updateSectionContent = (section, key, value) => updatePage("sectionContent", {
    ...page.sectionContent,
    [section]: { ...page.sectionContent?.[section], [key]: value }
  });
  return <div className="builder-section"><div className="builder-heading"><span className="builder-icon icon-green"><FileText size={18} /></span><div><h2>Your event page</h2><p>A warm welcome, a good story, and the details people need.</p></div></div>
    <div className="form-stack builder-form"><label>Page headline<input value={page.headline} maxLength={160} onChange={(e) => updatePage("headline", e.target.value)} placeholder="A gathering worth showing up for." /></label><label>One-line introduction<input value={page.subtitle} maxLength={200} onChange={(e) => updatePage("subtitle", e.target.value)} placeholder="Good ideas are better together." /></label>
      <label>About this event<textarea rows="4" maxLength={3000} value={page.about || event.description} onChange={(e) => updatePage("about", e.target.value)} placeholder="Tell people what makes this one special..." /></label>
      <ImagePicker label="Banner image" hint="Upload a JPG, PNG, GIF, WebP or AVIF image (up to 5 MB), or paste a public image URL." value={page.bannerUrl || ""} onChange={(value) => updatePage("bannerUrl", value)} />
      <ImagePicker label="Event logo" hint="Optional — add a logo to the public event page." value={page.logoUrl || ""} onChange={(value) => updatePage("logoUrl", value)} />
      <div className="label-with-note"><span>Little reasons to come</span><span>These become your event highlights.</span></div>
      <div className="editable-list">{page.highlights.map((item, index) => <div className="editable-item" key={`${index}-${item}`}><span className="highlight-star">✳</span><input value={item} onChange={(e) => updatePage("highlights", page.highlights.map((value, i) => i === index ? e.target.value : value))} /><button className="icon-button danger-hover" onClick={() => updatePage("highlights", page.highlights.filter((_, i) => i !== index))} aria-label="Remove highlight"><X size={15} /></button></div>)}</div>
      <div className="inline-add"><input value={highlight} onChange={(e) => setHighlight(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addHighlight())} placeholder="Add another reason..." /><button className="text-link" onClick={addHighlight}><Plus size={15} /> Add</button></div>
      <div className="label-with-note section-reorder-title"><span>Section content</span><span>Choose your own headings and details for each section.</span></div>
      <div className="section-content-list">{page.sections.map((section) => <div className="section-content-card" key={section}><strong>{SECTION_LABELS[section]}</strong><label>Section heading<input maxLength={160} value={page.sectionContent?.[section]?.heading ?? SECTION_DEFAULT_CONTENT[section].heading} onChange={(e) => updateSectionContent(section, "heading", e.target.value)} /></label>{section !== "about" && <label>Details<textarea rows="3" maxLength={3000} value={page.sectionContent?.[section]?.body || ""} onChange={(e) => updateSectionContent(section, "body", e.target.value)} placeholder={SECTION_DEFAULT_CONTENT[section].hint} /></label>}</div>)}</div>
      <div className="label-with-note section-reorder-title"><span>Page sections</span><span>Choose what to show, then move them into place.</span></div>
      <div className="section-list">{page.sections.map((section, index) => <div className="section-item" key={section}><span className="section-grip">⠿</span><strong>{SECTION_LABELS[section]}</strong><div><button className="icon-button" disabled={index === 0} onClick={() => moveSection(index, -1)} aria-label="Move section up"><ArrowUp size={15} /></button><button className="icon-button" disabled={index === page.sections.length - 1} onClick={() => moveSection(index, 1)} aria-label="Move section down"><ArrowDown size={15} /></button><button className="icon-button danger-hover" onClick={() => updatePage("sections", page.sections.filter((item) => item !== section))} aria-label="Remove section"><X size={15} /></button></div></div>)}</div>
      {page.sections.length < 7 && <div className="inline-add section-add"><select value="" onChange={(e) => e.target.value && updatePage("sections", [...page.sections, e.target.value])}><option value="">Add a page section…</option>{Object.keys(SECTION_LABELS).filter((section) => !page.sections.includes(section)).map((section) => <option key={section} value={section}>{SECTION_LABELS[section]}</option>)}</select><Plus size={16} /></div>}
      <label>Accent color<div className="color-control"><input type="color" value={page.accent || "#c5f277"} onChange={(e) => updatePage("accent", e.target.value)} /><span>{page.accent || "#c5f277"}</span><small>A little color makes it yours.</small></div></label>
      <label>Heading style<select value={page.font || "modern"} onChange={(e) => updatePage("font", e.target.value)}><option value="modern">Modern sans serif</option><option value="classic">Classic serif</option></select></label>
    </div></div>;
}

function ImagePicker({ label, hint, value, onChange }) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");
    const inputId = `image-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    const handleUpload = async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      setUploading(true);
      setError("");
      try {
        const { url } = await uploadImage(file);
        onChange(url);
      } catch (uploadError) {
        setError(uploadError.message);
      } finally {
        setUploading(false);
        event.target.value = "";
      }
    };

    return <div className="image-picker">
      <div className="image-picker-heading"><strong>{label}</strong><span>{hint}</span></div>
      <div className="image-picker-controls">
        {value && <img className="image-picker-preview" src={value} alt={`${label} preview`} />}
        <label className="button button-light button-small image-upload-button" htmlFor={inputId}>
          {uploading ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}
          {uploading ? "Uploading…" : value ? "Replace image" : "Upload image"}
          <input id={inputId} type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/avif" onChange={handleUpload} disabled={uploading} />
        </label>
        {value && <button className="text-link" onClick={() => onChange("")}><X size={14} /> Remove</button>}
      </div>
      <input className="image-url-input" type="url" value={value.startsWith("/uploads/") ? "" : value} onChange={(event) => onChange(event.target.value)} placeholder="Or paste an image URL…" />
      {error && <span className="image-upload-error" role="alert">{error}</span>}
    </div>;
}

const FIELD_TYPES = [
  ["text", "Short text"], ["textarea", "Long text"], ["email", "Email address"],
  ["phone", "Phone number"], ["number", "Number"], ["select", "Dropdown"],
  ["radio", "Single choice"], ["checkbox", "Checkboxes"], ["date", "Date"]
];

const QUESTION_PRESETS = [
  { id: "name", label: "Full name", type: "text", required: true },
  { id: "email", label: "Email", type: "email", required: true },
  { id: "phone", label: "Phone", type: "phone" },
  { id: "college", label: "College / University", type: "text" },
  { id: "course", label: "Course / Branch", type: "text" },
  { id: "year", label: "Year of study", type: "select", options: ["1st year", "2nd year", "3rd year", "4th year", "Other"] },
  { id: "company", label: "Company", type: "text" },
  { id: "designation", label: "Designation", type: "text" },
  { id: "age", label: "Age", type: "number" },
  { id: "gender", label: "Gender", type: "select", options: ["Female", "Male", "Non-binary", "Prefer not to say"] },
  { id: "address", label: "Address", type: "textarea" }
];

const DEFAULT_FIELD_LABELS = {
  text: "New question",
  textarea: "New question",
  email: "Email",
  phone: "Phone",
  number: "Number",
  select: "New question",
  radio: "New question",
  checkbox: "New question",
  date: "Date"
};

function FormEditor({ event, update }) {
  const addField = () => {
    const id = `field_${Math.random().toString(36).slice(2, 8)}`;
    update("fields", [...event.fields, newField(id, "New question", "text")]);
  };
  const addSuggestedField = (presetId) => {
    const preset = QUESTION_PRESETS.find((item) => item.id === presetId);
    if (!preset || event.fields.length >= 25) return;
    const id = `field_${Math.random().toString(36).slice(2, 8)}`;
    update("fields", [...event.fields, {
      ...newField(id, preset.label, preset.type, Boolean(preset.required)),
      options: preset.options || []
    }]);
  };
  const updateField = (index, key, value) => update("fields", event.fields.map((field, i) => i === index ? { ...field, [key]: value } : field));
  const changeFieldType = (index, type) => update("fields", event.fields.map((field, i) => i === index
    ? {
      ...field,
      type,
      label: field.label === DEFAULT_FIELD_LABELS[field.type] ? DEFAULT_FIELD_LABELS[type] : field.label
    }
    : field));
  return <div className="builder-section"><div className="builder-heading"><span className="builder-icon icon-lavender"><ClipboardList size={18} /></span><div><h2>Guest details</h2><p>Ask what you need to make everyone feel at home.</p></div></div>
    <div className="form-tip"><Sparkles size={16} /><span><strong>Keep it light.</strong> A few good questions make it easier for people to say yes.</span></div>
    <div className="custom-fields">{event.fields.map((field, index) => {
      const choices = ["select", "radio", "checkbox"].includes(field.type);
      return <div className="custom-field-card" key={field.id}><div className="custom-field-top"><span className="field-count">{String(index + 1).padStart(2, "0")}</span><div className="custom-field-label"><input aria-label="Question label" value={field.label} onChange={(e) => updateField(index, "label", e.target.value)} /></div><select aria-label="Question type" value={field.type} onChange={(e) => changeFieldType(index, e.target.value)}>{FIELD_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="icon-button danger-hover" disabled={event.fields.length === 1} onClick={() => update("fields", event.fields.filter((_, i) => i !== index))} aria-label="Remove question"><Trash2 size={15} /></button></div>
        {choices && <label className="field-options">Options <input value={field.options.join(", ")} onChange={(e) => updateField(index, "options", e.target.value.split(",").map((item) => item.trim()).filter(Boolean))} placeholder="Student, Professional, Other" /><small>Separate choices with commas.</small></label>}
        <label className="required-switch"><input type="checkbox" checked={field.required} onChange={(e) => updateField(index, "required", e.target.checked)} /><span className="switch-track" /><span>Required question</span></label>
      </div>;
    })}</div>
    {event.fields.length < 25 && <div className="question-add-controls"><button className="add-field-button" onClick={addField}><span><Plus size={16} /></span> Add a question</button><label className="inline-add question-preset-add"><select aria-label="Add a suggested question" value="" onChange={(e) => addSuggestedField(e.target.value)}><option value="">Add a suggested question…</option>{QUESTION_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}</select><Plus size={16} /></label></div>}
    <div className="builder-footnote"><CheckCircle2 size={15} /> Keep one required email field for confirmation; email and phone fields are format-checked.</div>
  </div>;
}

function TicketsEditor({ event, update }) {
  const updateTicket = (index, key, value) => update("tickets", event.tickets.map((ticket, i) => i === index ? { ...ticket, [key]: value } : ticket));
  const addTicket = () => update("tickets", [...event.tickets, { id: `ticket_${Math.random().toString(36).slice(2, 8)}`, name: "New ticket", description: "", quantity: 25 }]);
  const allocated = event.tickets.reduce((total, ticket) => total + Number(ticket.quantity || 0), 0);
  return <div className="builder-section"><div className="builder-heading"><span className="builder-icon icon-peach"><Ticket size={18} /></span><div><h2>Tickets & seats</h2><p>Every ticket is free. Choose who it’s for and how many can come.</p></div></div>
    <div className="free-ticket-note"><span>FREE</span><div><strong>Good things, no price tag.</strong><small>Ticket categories are only for organizing your guests.</small></div></div>
    <div className="custom-fields">{event.tickets.map((ticket, index) => <div className="ticket-builder-card" key={ticket.id}><div className="custom-field-top"><span className="ticket-builder-icon"><Ticket size={16} /></span><div className="custom-field-label"><input aria-label="Ticket name" value={ticket.name} onChange={(e) => updateTicket(index, "name", e.target.value)} /></div><button className="icon-button danger-hover" disabled={event.tickets.length === 1} onClick={() => update("tickets", event.tickets.filter((_, i) => i !== index))} aria-label="Remove ticket category"><Trash2 size={15} /></button></div><div className="ticket-input-row"><label>Short description<input value={ticket.description} onChange={(e) => updateTicket(index, "description", e.target.value)} placeholder="Who is this ticket for?" /></label><label>Available seats<input type="number" min="1" value={ticket.quantity} onChange={(e) => updateTicket(index, "quantity", Number(e.target.value))} /></label></div></div>)}</div>
    {event.tickets.length < 20 && <button className="add-field-button" onClick={addTicket}><span><Plus size={16} /></span> Add a ticket category</button>}
    <div className="capacity-card"><div className="capacity-copy"><span>EVENT CAPACITY</span><strong>How many people can join?</strong><small>Ticket quantities add up to {allocated} seats.</small></div><input type="number" min="1" max="100000" value={event.capacity} onChange={(e) => update("capacity", Number(e.target.value))} aria-label="Event capacity" /></div>
    <div className="form-row dates-row"><label>Registration opens<input type="date" max={dayBefore(event.eventDate)} value={event.registrationStart || ""} onChange={(e) => update("registrationStart", e.target.value)} /></label><label>Registration closes<input type="date" min={event.registrationStart || undefined} max={dayBefore(event.eventDate)} value={event.registrationEnd || ""} onChange={(e) => update("registrationEnd", e.target.value)} /><small>Must be on or before one day before the event; defaults to that date.</small></label></div>
  </div>;
}

function EventPreview({ event }) {
  const [fullPreview, setFullPreview] = useState(false);
  const date = event.eventDate ? dateLabel(event.eventDate, { month: "long", day: "numeric", year: "numeric" }) : "Date to be announced";
  return <><aside className="preview-column" style={{ "--event-font": event.page.font === "classic" ? "Georgia, serif" : "'Manrope', sans-serif" }}><div className="preview-heading"><div><span className="panel-overline">A LITTLE PREVIEW</span><h3>It’s starting to take shape.</h3></div><button className="preview-eye" aria-label="Open full page preview" onClick={() => setFullPreview(true)}><ExternalLink size={16} /></button></div><div className="preview-frame">
    <div className="preview-banner" style={{ backgroundImage: event.page.bannerUrl ? `linear-gradient(180deg,rgba(18,30,20,.02),rgba(18,30,20,.35)),url("${event.page.bannerUrl}")` : undefined }}><span className="preview-brand-mark"><Sparkles size={14} /></span><span className="preview-category">{event.category}</span></div>
    <div className="preview-body"><div className="preview-org">{event.organizerName || "Your organization"}</div><h2>{event.page.headline || event.name || "Your headline goes here."}</h2><p>{event.page.subtitle || event.description || "A little introduction will find its way here."}</p><div className="preview-meta"><span><CalendarDays size={13} /> {date}</span><span><MapPin size={13} /> {event.venue || event.mode}</span></div><div className="preview-divider" /><div className="preview-about-title">A little about it</div><p>{event.page.about || event.description || "Tell your guests what makes this event worth coming to."}</p><div className="preview-highlight">{event.page.highlights?.slice(0, 2).map((text) => <span key={text}><span>✳</span>{text}</span>)}</div><div className="preview-button" style={{ background: event.page.accent }}>Save me a seat <ArrowRight size={13} /></div><small className="preview-count">{event.fields.length} registration questions · {event.tickets.length} ticket {event.tickets.length === 1 ? "option" : "options"}</small></div>
  </div><div className="preview-help"><Sparkles size={15} /><span>This preview updates as you make it yours.</span></div></aside>{fullPreview && <FullEventPreview event={event} onClose={() => setFullPreview(false)} />}</>;
}

function FullEventPreview({ event, onClose }) {
  useEffect(() => {
    const closeOnEscape = (keyboardEvent) => keyboardEvent.key === "Escape" && onClose();
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const sectionContent = event.page.sectionContent || {};
  const sectionLabels = {
    about: "ABOUT THE EVENT",
    schedule: "EVENT SCHEDULE",
    speakers: "SPEAKERS & GUESTS",
    sponsors: "SPONSORS",
    venue: "VENUE DETAILS",
    faq: "FREQUENTLY ASKED QUESTIONS",
    contact: "CONTACT INFORMATION"
  };
  return <div className="full-preview-overlay" onMouseDown={(mouseEvent) => mouseEvent.target === mouseEvent.currentTarget && onClose()}>
    <section className="full-preview-dialog" role="dialog" aria-modal="true" aria-label="Full event page preview">
      <header className="full-preview-toolbar"><div><span className="panel-overline">PAGE PREVIEW</span><strong>See how your event will look to guests.</strong></div><button className="button button-light button-small" onClick={onClose}><X size={15} /> Close preview</button></header>
      <div className="public-page full-preview-page" style={{ "--event-accent": event.page.accent || "#c5f277", "--event-font": event.page.font === "classic" ? "Georgia, serif" : "'Manrope', sans-serif" }}>
        <header className="public-header"><Link className="brand" to="/"><span className="brand-mark"><Sparkles size={17} /></span> eventforge</Link><span className="public-header-label">A LITTLE SOMETHING TO LOOK FORWARD TO</span><span className="public-host">Hosted by <strong>{event.organizerName || "Your hosts"}</strong></span></header>
        <main className="public-main">
          <section className="public-hero" style={{ backgroundImage: event.page.bannerUrl ? `linear-gradient(90deg,rgba(18,31,24,.76),rgba(18,31,24,.20)),url("${event.page.bannerUrl}")` : undefined }}>
            <div className="public-hero-content">{event.page.logoUrl && <img className="event-logo" src={event.page.logoUrl} alt="" />}<span className="public-category">{event.category} <i /> {event.mode}</span><h1>{event.page.headline || event.name || "Your event headline"}</h1><p>{event.page.subtitle || event.description || "Your event introduction will appear here."}</p><div className="hero-metadata"><span><CalendarDays size={16} /> {event.eventDate ? dateLabel(event.eventDate) : "Date to be announced"}{event.startTime && ` · ${event.startTime}`}</span><span><MapPin size={16} /> {event.venue || event.mode}</span></div></div>
            <div className="hero-bottom"><span>AN AFTERNOON TO MAKE SOMETHING OF</span><span>SCROLL A LITTLE <ArrowDown size={14} /></span></div>
          </section>
          <div className="public-content-grid"><div className="public-story">
            {event.page.sections.map((section) => <section key={section} className="public-section">
              <span className="public-section-label">{sectionLabels[section]}</span>
              <h2>{sectionContent[section]?.heading || SECTION_DEFAULT_CONTENT[section]?.heading || SECTION_LABELS[section]}</h2>
              <p className={section === "about" ? "" : "section-extra"}>{section === "about" ? event.page.about || event.description || "Your event story will appear here." : sectionContent[section]?.body || SECTION_DEFAULT_CONTENT[section]?.hint || "Add details in the page editor."}</p>
              {section === "about" && event.page.highlights?.length > 0 && <div className="public-highlights">{event.page.highlights.map((item) => <span key={item}><span>✳</span>{item}</span>)}</div>}
              {section === "venue" && <p>{event.venue || event.mode} · {event.eventDate ? dateLabel(event.eventDate) : "Date to be announced"}</p>}
              {section === "contact" && <a href={`mailto:${event.contactEmail}`}>{event.contactEmail}</a>}
            </section>)}
          </div>
          <aside className="registration-card preview-registration-card"><div className="registration-card-head"><span className="panel-overline">COME ON IN</span><h2>Save your <em>seat.</em></h2><p>Registration form preview · free tickets</p></div><div className="preview-registration-content"><strong>Ticket categories</strong>{event.tickets.map((ticket) => <span key={ticket.id}>{ticket.name} <small>{ticket.quantity} seats</small></span>)}<strong>Your questions</strong>{event.fields.map((field) => <span key={field.id}>{field.label}{field.required && <small>Required</small>}</span>)}</div><div className="preview-registration-button">Count me in</div></aside></div>
        </main>
        <footer className="public-footer"><span className="brand"><span className="brand-mark"><Sparkles size={15} /></span> eventforge</span><span>Made for the moments that bring us closer.</span></footer>
      </div>
    </section>
  </div>;
}

function EventManagement() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [ticketFilter, setTicketFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [expandedRegistration, setExpandedRegistration] = useState("");
  const [copied, setCopied] = useState(false);
  const load = useCallback(() => api(`/events/${eventId}`).then(setData).catch((requestError) => setError(requestError.message)), [eventId]);
  useEffect(() => { load(); }, [load]);

  const updateStatus = async (status) => {
    const { event } = data;
    try {
      const result = await api(`/events/${event.id}`, { method: "PUT", body: JSON.stringify({ ...event, status }) });
      setData((current) => ({ ...current, event: result.event }));
    } catch (requestError) {
      setError(requestError.message);
    }
  };
  const deleteEvent = async () => {
    if (!window.confirm(`Delete "${data.event.name}" and its registrations? This cannot be undone.`)) return;
    try {
      await api(`/events/${eventId}`, { method: "DELETE" });
      navigate("/events");
    } catch (requestError) {
      setError(requestError.message);
    }
  };
  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/event/${data.event.slug}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  const event = data?.event;
  const tickets = event?.tickets || [];
  const filtered = useMemo(() => (data?.registrations || []).filter((registration) => {
    const values = Object.values(registration.participant).join(" ").toLowerCase();
    return (ticketFilter === "all" || registration.ticketId === ticketFilter)
      && (!dateFilter || registration.createdAt.slice(0, 10) === dateFilter)
      && `${fullName(registration.participant, event?.fields)} ${values}`.toLowerCase().includes(query.toLowerCase());
  }), [data, dateFilter, query, ticketFilter]);

  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <PageLoading />;

  return <>
    <div className="editor-top"><button className="back-link" onClick={() => navigate("/events")}><ArrowLeft size={16} /> All events</button><span className={`status-pill status-${event.status}`}>{event.status}</span></div>
    <div className="management-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> {event.category.toUpperCase()} · {event.mode.toUpperCase()}</div><h1>{event.name}</h1><p><CalendarDays size={15} /> {dateLabel(event.eventDate)} {event.startTime && `· ${event.startTime}`} <span className="heading-dot">·</span><MapPin size={15} /> {event.venue || event.mode}</p></div><div className="management-actions"><Link className="button button-light" to={`/events/${event.id}/edit`}><Settings2 size={16} /> Edit event</Link>{event.status !== "draft" && <button className="button button-light" onClick={() => updateStatus("draft")}><X size={15} /> Unpublish</button>}<button className="button button-dark" onClick={() => updateStatus(event.status === "published" ? "closed" : "published")}><Globe2 size={16} />{event.status === "published" ? "Close registrations" : event.status === "closed" ? "Reopen registrations" : "Publish event"}</button><button className="button button-delete" onClick={deleteEvent}><Trash2 size={15} /> Delete event</button></div></div>
    {error && <div className="inline-error" role="alert">{error}</div>}
    <section className="management-stats"><div><span>TOTAL REGISTRATIONS</span><strong>{data.registrations.length}</strong><small>People who said yes</small></div>{tickets.map((ticket) => <div key={ticket.id}><span>{ticket.name.toUpperCase()}</span><strong>{data.registrations.filter((registration) => registration.ticketId === ticket.id).length} <small>/ {ticket.quantity}</small></strong><small>{Math.max(0, ticket.quantity - data.registrations.filter((registration) => registration.ticketId === ticket.id).length)} seats left</small></div>)}<div><span>EVENT CAPACITY</span><strong>{Math.max(0, event.capacity - data.registrations.length)} <small>/ {event.capacity}</small></strong><small>Seats remaining</small></div></section>
    <div className="public-link-banner"><div className="public-link-icon"><Globe2 size={18} /></div><div><strong>{event.status === "published" ? "Your event’s out in the world" : event.status === "closed" ? "Your event page is still public" : "Your public link is waiting"}</strong><span>{event.status === "published" ? "Share the link and let the right people find you." : event.status === "closed" ? "Registrations are closed, but guests can still view the event." : "Publish your event when you’re ready to welcome guests."}</span></div><code>{window.location.host}/event/{event.slug}</code><button className="button button-light button-small" onClick={copyLink}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy link"}</button></div>
    <section className="panel registrations-panel"><div className="registrations-header"><div><span className="panel-overline">THE PEOPLE SHOWING UP</span><h2>Guest list <span className="guest-count">{data.registrations.length}</span></h2></div><a className="button button-light button-small" href={`/api/events/${event.id}/registrations.csv`}><Download size={15} /> Export CSV</a></div>
      <div className="registrations-tools"><label className="search-field"><Search size={16} /><input placeholder="Search name, email or phone" value={query} onChange={(e) => setQuery(e.target.value)} /></label><select value={ticketFilter} onChange={(e) => setTicketFilter(e.target.value)}><option value="all">All ticket categories</option>{tickets.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.name}</option>)}</select><input className="registration-date-filter" type="date" aria-label="Filter registrations by date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} /><span className="results-count">{filtered.length} {filtered.length === 1 ? "guest" : "guests"}</span></div>
      {filtered.length ? <div className="table-scroll"><table className="guest-table"><thead><tr><th>GUEST</th><th>EMAIL</th><th>TICKET</th><th>REGISTERED</th><th>ID</th><th></th></tr></thead><tbody>{filtered.map((registration) => {
        const name = fullName(registration.participant, event.fields);
        const emailField = event.fields.find((field) => field.type === "email" || /email/i.test(field.label));
        const email = registration.participant.email || (emailField && registration.participant[emailField.id]) || "—";
        const ticket = tickets.find((item) => item.id === registration.ticketId);
        const expanded = expandedRegistration === registration.id;
        return <Fragment key={registration.id}>
          <tr><td><div className="guest-name"><span>{String(name).slice(0, 1).toUpperCase()}</span>{name}</div></td><td>{String(email)}</td><td><span className="ticket-pill">{ticket?.name || "Ticket"}</span></td><td>{dateLabel(registration.createdAt.slice(0, 10), { month: "short", day: "numeric", year: "numeric" })}</td><td><code>{registration.code}</code></td><td><button className="details-toggle" aria-expanded={expanded} onClick={() => setExpandedRegistration(expanded ? "" : registration.id)}>{expanded ? "Hide" : "Details"}</button></td></tr>
          {expanded && <tr className="guest-details-row"><td colSpan="6"><div className="guest-details">{event.fields.map((field) => {
            const value = registration.participant[field.id];
            return <div key={field.id}><span>{field.label}</span><strong>{Array.isArray(value) ? value.join(", ") : value === undefined || value === "" ? "—" : String(value)}</strong></div>;
          })}<div><span>Registration ID</span><strong>{registration.code}</strong></div></div></td></tr>}
        </Fragment>;
      })}</tbody></table></div> : <EmptyState title={data.registrations.length ? "No guests match that search." : "A guest list is getting ready."} text={data.registrations.length ? "Try another name, email or ticket category." : "When someone registers, their details will show up here."} />}
    </section>
  </>;
}

function PublicEvent() {
  const { slug } = useParams();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [ticketId, setTicketId] = useState("");
  const [busy, setBusy] = useState(false);
  const [registrationId, setRegistrationId] = useState("");
  const [registrationError, setRegistrationError] = useState("");
  const [emailInfo, setEmailInfo] = useState(null);

  useEffect(() => {
    api(`/public/events/${slug}`)
      .then(({ event: current }) => {
        setEvent(current);
        const available = current.tickets.find((ticket) => ticket.remaining > 0);
        setTicketId(available?.id || current.tickets[0]?.id || "");
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const register = async (formEvent) => {
    formEvent.preventDefault();
    setBusy(true);
    setRegistrationError("");
    try {
      const result = await api(`/public/events/${slug}/register`, {
        method: "POST",
        body: JSON.stringify({ ticketId, answers })
      });
      setRegistrationId(result.registrationId);
      const emailField = event.fields.find((field) => field.type === "email" && field.required);
      setEmailInfo({
        sent: result.emailSent,
        warning: result.emailWarning,
        recipient: emailField ? answers[emailField.id] : ""
      });
    } catch (requestError) {
      setRegistrationError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="screen-loader"><LoaderCircle className="spin" size={24} /></div>;
  if (error || !event) return <div className="public-not-found"><Link className="brand" to="/"><span className="brand-mark"><Sparkles size={17} /></span> eventforge</Link><div className="not-found-card"><span className="not-found-icon"><Globe2 size={23} /></span><h1>This event is taking a breather.</h1><p>{error || "This event isn’t available right now."}</p><Link className="button button-dark" to="/">Explore EventForge <ArrowRight size={16} /></Link></div><span className="public-footer-brand">A little magic, brought to you by <strong>eventforge</strong></span></div>;
  if (registrationId) return <Confirmation event={event} registrationId={registrationId} emailInfo={emailInfo} />;

  const accent = event.page.accent || "#c5f277";
  const sectionContent = event.page.sectionContent || {};
  return <div className="public-page" style={{ "--event-accent": accent, "--event-font": event.page.font === "classic" ? "Georgia, serif" : "'Manrope', sans-serif" }}>
    <header className="public-header"><Link className="brand" to="/"><span className="brand-mark"><Sparkles size={17} /></span> eventforge</Link><span className="public-header-label">A LITTLE SOMETHING TO LOOK FORWARD TO</span><span className="public-host">Hosted by <strong>{event.organizerName || "Your hosts"}</strong></span></header>
    <main className="public-main">
      <section className="public-hero" style={{ backgroundImage: event.page.bannerUrl ? `linear-gradient(90deg,rgba(18,31,24,.76),rgba(18,31,24,.20)),url("${event.page.bannerUrl}")` : undefined }}>
        <div className="public-hero-content">{event.page.logoUrl && <img className="event-logo" src={event.page.logoUrl} alt="" />}<span className="public-category">{event.category} <i /> {event.mode}</span><h1>{event.page.headline || event.name}</h1><p>{event.page.subtitle || event.description}</p><div className="hero-metadata"><span><CalendarDays size={16} /> {dateLabel(event.eventDate)}{event.startTime && ` · ${event.startTime}`}</span><span><MapPin size={16} /> {event.venue || event.mode}</span></div></div>
        <div className="hero-bottom"><span>AN AFTERNOON TO MAKE SOMETHING OF</span><span>SCROLL A LITTLE <ArrowDown size={14} /></span></div>
      </section>
      <div className="public-content-grid"><div className="public-story">
        {event.page.sections.includes("about") && <section className="public-section about-section"><span className="public-section-label">A NOTE FROM YOUR HOSTS</span><h2>{sectionContent.about?.heading || "Come as you are. Leave with a little more."}</h2><p>{event.page.about || event.description}</p>{event.page.highlights?.length > 0 && <div className="public-highlights">{event.page.highlights.map((item) => <span key={item}><span>✳</span>{item}</span>)}</div>}</section>}
        {event.page.sections.includes("schedule") && <section className="public-section"><span className="public-section-label">A LOOSE PLAN</span><h2>{sectionContent.schedule?.heading || "A little rhythm to the day."}</h2>{sectionContent.schedule?.body && <p className="section-extra">{sectionContent.schedule.body}</p>}<div className="schedule-list"><div><time>{event.startTime}</time><i /><span><strong>Doors open</strong><small>Come in, get comfortable, meet someone new.</small></span></div><div><time>{event.startTime}</time><i /><span><strong>Time together</strong><small>A good program, made for curious minds.</small></span></div><div><time>{event.endTime}</time><i /><span><strong>One last hello</strong><small>Take the conversation somewhere lovely.</small></span></div></div></section>}
        {event.page.sections.includes("speakers") && <section className="public-section mini-section"><span className="public-section-label">GOOD PEOPLE, GOOD IDEAS</span><h2>{sectionContent.speakers?.heading || "Who you’ll meet."}</h2><p>{sectionContent.speakers?.body || "Our hosts and guests are getting ready to make this afternoon special. More details soon."}</p></section>}
        {event.page.sections.includes("sponsors") && <section className="public-section mini-section"><span className="public-section-label">MADE POSSIBLE TOGETHER</span><h2>{sectionContent.sponsors?.heading || "A few friends of the gathering."}</h2><p>{sectionContent.sponsors?.body || `Made with care by ${event.organizerName || "our hosts"} and good friends of the community.`}</p></section>}
        {event.page.sections.includes("venue") && <section className="public-section venue-card"><span className="venue-icon"><MapPin size={19} /></span><div><span className="public-section-label">{sectionContent.venue?.heading || "WHERE WE’LL BE"}</span><h2>{event.venue || (event.mode === "Online" ? "A link will be shared with guests." : "Venue details coming soon.")}</h2><p>{event.mode} · {dateLabel(event.eventDate)}{event.startTime ? `, ${event.startTime}` : ""}</p>{sectionContent.venue?.body && <p className="venue-extra">{sectionContent.venue.body}</p>}</div></section>}
        {event.page.sections.includes("faq") && <section className="public-section mini-section"><span className="public-section-label">A FEW LITTLE ANSWERS</span><h2>{sectionContent.faq?.heading || "Good questions, good to know."}</h2>{sectionContent.faq?.body && <p className="section-extra">{sectionContent.faq.body}</p>}<details><summary>Is there a cost to come along?<ChevronDown size={16} /></summary><p>Nope. This gathering is completely free.</p></details><details><summary>What should I bring?<ChevronDown size={16} /></summary><p>Just yourself, and maybe a question you’ve been carrying around.</p></details></section>}
        {event.page.sections.includes("contact") && <section className="public-contact"><span><Mail size={17} /></span><div><strong>{sectionContent.contact?.heading || "Wondering about something?"}</strong><small>{sectionContent.contact?.body || "Our door is always open."}</small></div><a href={`mailto:${event.contactEmail}`}>{event.contactEmail} <ArrowUpRight size={14} /></a></section>}
      </div>
      <aside className="registration-card" id="register"><div className="registration-card-head"><span className="panel-overline">COME ON IN</span><h2>Save your <em>seat.</em></h2><p>We’d love to see you there.</p></div>
        {event.registrationOpen ? <form onSubmit={register} className="registration-form"><div className="registration-seats"><span><Users size={15} /> {event.remaining} seats left</span><span>Completely free</span></div>
          <label className="public-label">Your ticket<select value={ticketId} onChange={(e) => setTicketId(e.target.value)} required>{event.tickets.map((ticket) => <option key={ticket.id} value={ticket.id} disabled={ticket.remaining < 1}>{ticket.name}{ticket.remaining < 1 ? " · Full" : ` · ${ticket.remaining} left`}</option>)}</select></label>
          {event.fields.map((field) => <PublicFormField key={field.id} field={field} value={answers[field.id]} onChange={(value) => setAnswers((current) => ({ ...current, [field.id]: value }))} />)}
          {registrationError && <div className="inline-error" role="alert">{registrationError}</div>}
          <button className="button button-dark button-full registration-submit" disabled={busy || !ticketId}>{busy ? <LoaderCircle className="spin" size={17} /> : <Check size={16} />} Count me in</button><div className="privacy-note"><span><CheckCircle2 size={14} /></span> Your details stay with the event organizers.</div>
        </form> : <div className="registration-closed"><span><CheckCircle2 size={20} /></span><strong>For this one, registration is closed.</strong><p>Keep an eye out for the next gathering.</p></div>}
        <div className="registration-made-by"><span className="tiny-sparkle">✳</span> Thoughtfully made with <strong>eventforge</strong></div>
      </aside></div>
    </main>
    <footer className="public-footer"><Link className="brand" to="/"><span className="brand-mark"><Sparkles size={15} /></span> eventforge</Link><span>Made for the moments that bring us closer.</span></footer>
  </div>;
}

function PublicFormField({ field, value, onChange }) {
  const common = {
    id: `field-${field.id}`,
    required: field.required,
    value: field.type === "checkbox" ? undefined : value || "",
    onChange: (event) => onChange(field.type === "checkbox"
      ? event.target.checked
        ? [...(Array.isArray(value) ? value : []), event.target.value]
        : (Array.isArray(value) ? value : []).filter((item) => item !== event.target.value)
      : event.target.value)
  };
  const inputType = field.type === "email" ? "email" : field.type === "phone" ? "tel" : field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
  return <fieldset className="public-field"><legend>{field.label}{field.required && <span> *</span>}</legend>
    {field.type === "textarea" ? <textarea {...common} rows="3" placeholder={`Your ${field.label.toLowerCase()}...`} /> :
      field.type === "select" ? <select {...common}><option value="">Choose one…</option>{field.options.map((option) => <option key={option}>{option}</option>)}</select> :
      ["radio", "checkbox"].includes(field.type) ? <div className="public-choice-list">{field.options.map((option, index) => <label key={option}><input type={field.type} name={field.id} value={option} checked={field.type === "checkbox" ? (value || []).includes(option) : value === option} onChange={common.onChange} required={field.required && (field.type === "radio" ? !value : index === 0 && !(value || []).length)} /><span>{option}</span></label>)}</div> :
      <input {...common} type={inputType} placeholder={`Your ${field.label.toLowerCase()}...`} />}
  </fieldset>;
}

function Confirmation({ event, registrationId, emailInfo }) {
  const emailMessage = emailInfo?.sent
    ? `A confirmation email is on its way to ${emailInfo.recipient}.`
    : emailInfo?.warning || "No confirmation email was sent. Keep your registration ID safe.";
  return <div className="confirmation-page"><Link className="brand" to="/"><span className="brand-mark"><Sparkles size={17} /></span> eventforge</Link><div className="confirmation-card"><div className="confirmation-check"><Check size={25} /></div><span className="panel-overline">WELL, THIS IS EXCITING</span><h1>You’re on the <em>list.</em></h1><p>We’re so glad you’re coming to <strong>{event.name}</strong>.</p><div className="confirmation-details"><span><CalendarDays size={16} /> {dateLabel(event.eventDate)}{event.startTime ? ` · ${event.startTime}` : ""}</span><span><MapPin size={16} /> {event.venue || event.mode}</span></div><div className="confirmation-id"><span>YOUR REGISTRATION ID</span><strong>{registrationId}</strong></div><p className="confirmation-note">{emailMessage} Keep this little code somewhere safe.</p><a className="text-link" href={`mailto:${event.contactEmail}`}>Questions? Say hello <ArrowRight size={14} /></a></div><span className="public-footer-brand">A little magic, brought to you by <strong>eventforge</strong></span></div>;
}

function PageLoading() {
  return <div className="content-loader"><LoaderCircle className="spin" size={21} /><span>Getting everything ready…</span></div>;
}

function ErrorState({ message, onRetry }) {
  return <div className="state-card"><span className="state-card-icon"><CircleHelp size={22} /></span><h2>Something’s not quite right.</h2><p>{message}</p>{onRetry && <button className="button button-light button-small" onClick={onRetry}>Try again <ArrowRight size={14} /></button>}</div>;
}

function EmptyState({ title, text, action }) {
  return <div className="empty-state"><span className="empty-illustration"><Sparkles size={19} /></span><strong>{title}</strong><p>{text}</p>{action}</div>;
}

export default App;
