import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Compass, Download, Edit3, Filter, GraduationCap, LayoutDashboard, MapPin, Plus, Search, Settings2, ShieldCheck, Sparkles, TicketCheck, Trash2, Users, X } from 'lucide-react';

const configuredApi = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
const apiBase = (value) => value && !value.endsWith('/api') ? `${value}/api` : value;
const API = apiBase(configuredApi) || (import.meta.env.DEV ? 'http://127.0.0.1:5000/api' : '');
const categories = ['Technology', 'Cultural', 'Career', 'Design', 'Sports', 'Sustainability'];
const blank = { title: '', category: 'Technology', description: '', event_date: '', registration_deadline: '', start_time: '', end_time: '', location: '', capacity: '', banner_url: '' };
const uid = (event) => String(event.id);
const person = (reg) => reg.users || reg.user || {};
const n = (value) => Number(value || 0);
const dateText = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date to be announced';
const eventName = (event) => event.name || event.title || 'Untitled event';
const eventDate = (event) => event.date || event.event_date;
const eventStart = (event) => event.startTime || event.start_time;
const eventBanner = (event) => event.banner || event.banner_url;
function eventImage(event) {
  if (eventBanner(event)) return eventBanner(event);
  const title = eventName(event).toLowerCase();
  const category = String(event.category || '').toLowerCase();
  if (/tech|innovation|summit|\bai\b|hackathon|coding/.test(title)) return '/images/event-tech-summit.png';
  if (/cultur|festival|concert|celebration|night/.test(title)) return '/images/event-cultural.svg';
  if (/career|startup|job|recruit|expo/.test(title)) return '/images/event-career.svg';
  if (/design|art|creative|prototype|workshop/.test(title)) return '/images/event-design.svg';
  if (/sport|basketball|football|athletic|game|gala/.test(title)) return '/images/event-sports.svg';
  if (/sustain|climate|green|environment/.test(title)) return '/images/event-sustainability.svg';
  if (category.includes('technology')) return '/images/event-tech-summit.png';
  if (category.includes('cultural')) return '/images/event-cultural.svg';
  if (category.includes('career')) return '/images/event-career.svg';
  if (category.includes('design')) return '/images/event-design.svg';
  if (category.includes('sport')) return '/images/event-sports.svg';
  if (category.includes('sustain')) return '/images/event-sustainability.svg';
  return null;
}
const errText = (e) => e?.message || 'Something went wrong. Please try again.';

async function request(path, options = {}) {
  if (!API) throw new Error('VITE_API_URL is not configured. Set it to your Render API URL ending in /api, then redeploy the frontend.');
  if (window.location.protocol === 'https:' && !API.startsWith('https://')) throw new Error('The deployed frontend requires an HTTPS API URL.');
  const response = await fetch(`${API}${path}`, { ...options, signal: options.signal || AbortSignal.timeout(12000), headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const body = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status})`);
  return body;
}

function App() {
  const [role, setRole] = useState('Student');
  const [page, setPage] = useState('Explore Events');
  const [userId, setUserId] = useState(() => localStorage.getItem('campusconnect-user-id') || '');
  const [idInput, setIdInput] = useState(userId);
  const [events, setEvents] = useState([]);
  const [counts, setCounts] = useState({});
  const [myRegs, setMyRegs] = useState([]);
  const [roster, setRoster] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [statusFilter, setStatusFilter] = useState('All events');
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState('');
  const [modal, setModal] = useState(false);

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const listed = await request('/events');
      const rows = Array.isArray(listed) ? listed : [];
      setEvents(rows);
      const pairs = await Promise.all(rows.map(async (event) => {
        try { const r = await request(`/events/${encodeURIComponent(uid(event))}/registrations`); return [uid(event), Array.isArray(r) ? r.length : 0]; }
        catch { return [uid(event), 0]; }
      }));
      setCounts(Object.fromEntries(pairs));
      if (userId) {
        const registrations = await request(`/me/registrations?user_id=${encodeURIComponent(userId)}`);
        setMyRegs(Array.isArray(registrations) ? registrations : []);
      } else setMyRegs([]);
    } catch (e) { setError(errText(e)); }
    finally { if (!quiet) setLoading(false); }
  }, [userId]);

  useEffect(() => { refresh(); const timer = window.setInterval(() => refresh(true), 15000); const onFocus = () => refresh(true); window.addEventListener('focus', onFocus); return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); }; }, [refresh]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(t); }, [notice]);
  const registered = useMemo(() => new Set(myRegs.map((r) => String(r.event_id))), [myRegs]);
  const myEvents = useMemo(() => events.filter((e) => String(e.organizer_id || '') === String(userId)), [events, userId]);
  const filtered = useMemo(() => events.filter((e) => {
    const term = query.trim().toLowerCase();
    const matches = !term || [eventName(e), e.description, e.location, e.category].some((x) => String(x || '').toLowerCase().includes(term));
    const cat = category === 'All categories' || e.category === category;
    const state = statusFilter === 'All events' || (statusFilter === 'Open' ? ['open', 'active', null, undefined].includes(e.status) : String(e.status).toLowerCase() !== 'open' && String(e.status).toLowerCase() !== 'active');
    return matches && cat && state;
  }), [events, query, category, statusFilter]);

  function setIdentity() { const clean = idInput.trim(); setUserId(clean); localStorage.setItem('campusconnect-user-id', clean); setNotice(clean ? 'Active campus profile updated.' : 'Enter your existing user ID to continue.'); }
  function switchRole(next) { setRole(next); setPage(next === 'Student' ? 'Explore Events' : 'Manage Events'); }
  async function act(key, operation, done) {
    setBusy(key); setError('');
    try {
      const result = await operation();
      if (done) setNotice(result?._warnings?.length ? `${done} ${result._warnings.join(' ')}` : done);
      setBusy('');
      void refresh(true);
    } catch (e) {
      setError(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'The request timed out. Check that the Flask API and Supabase are running, then try again.' : errText(e));
    } finally { setBusy(''); }
  }
  function startCreate() { setEditing(''); setForm(blank); setModal(true); }
  function startEdit(event) { setEditing(uid(event)); setForm({ ...blank, title: eventName(event), category: event.category || blank.category, description: event.description || '', event_date: eventDate(event) || '', registration_deadline: event.deadline || event.registration_deadline || '', start_time: eventStart(event) || '', end_time: event.endTime || event.end_time || '', location: event.location || '', capacity: event.capacity ?? '', banner_url: eventBanner(event) || '' }); setModal(true); }
  async function saveEvent(e) {
    e.preventDefault();
    if (!userId) { setError('Set your existing user ID before creating an event.'); return; }
    const cleanTitle = form.title.trim();
    if (!cleanTitle) { setError('Enter an event name before creating the event.'); return; }
    if (form.registration_deadline && form.event_date && form.registration_deadline > form.event_date) { setError('The registration deadline must be on or before the event date.'); return; }
    if (form.banner_url && !/^https?:\/\//i.test(form.banner_url.trim())) { setError('Enter a banner URL that starts with http:// or https://.'); return; }
    if (form.capacity !== '' && (!Number.isInteger(Number(form.capacity)) || Number(form.capacity) < 1)) { setError('Maximum participants must be a whole number greater than zero.'); return; }
    const payload = { name: cleanTitle, category: form.category, description: form.description.trim(), date: form.event_date || null, deadline: form.registration_deadline || null, startTime: form.start_time || null, endTime: form.end_time || null, location: form.location.trim(), capacity: form.capacity === '' ? null : Number(form.capacity), banner: form.banner_url.trim() || null, organizer_id: userId };
    await act('save', async () => { const result = await request(editing ? `/events/${encodeURIComponent(editing)}` : '/events', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) }); setModal(false); return result; }, editing ? 'Event updated.' : 'Event created.');
  }
  async function loadRoster(eventId) {
    setSelectedEvent(eventId); setRoster([]); setBusy('roster');
    try { const rows = await request(`/events/${encodeURIComponent(eventId)}/registrations`); setRoster(Array.isArray(rows) ? rows : []); }
    catch (e) { setError(errText(e)); }
    finally { setBusy(''); }
  }
  function exportRoster() {
    const header = ['Name', 'Student ID', 'Email', 'Department', 'Year'];
    const rows = roster.map((r) => { const p = person(r); return [p.name || p.full_name || '', p.student_id || p.id || r.user_id || '', p.email || '', p.department || '', p.year || '']; });
    const csv = [header, ...rows].map((row) => row.map((x) => `"${String(x).replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'campusconnect-roster.csv'; link.click(); URL.revokeObjectURL(link.href);
  }

  const openPage = role === 'Student' ? page === 'Explore Events' : page === 'Manage Events';
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#top" onClick={() => setPage(role === 'Student' ? 'Explore Events' : 'Manage Events')}><span className="brand-mark"><GraduationCap size={23}/></span><span><b>CampusConnect</b><small>Your Campus Hub</small></span></a>
      <div className="side-label">ACTIVE WORKSPACE</div><div className="workspace"><span className="workspace-dot"/><span>{role} Portal</span><ChevronDown size={15}/></div>
      <div className="side-label nav-label">MENU</div>
      <nav>{role === 'Student' ? <><button className={page === 'Explore Events' ? 'nav-item active' : 'nav-item'} onClick={() => setPage('Explore Events')}><Compass/>Explore Events</button><button className={page === 'My Registrations' ? 'nav-item active' : 'nav-item'} onClick={() => setPage('My Registrations')}><TicketCheck/>My Registrations</button></> : <button className={page === 'Manage Events' ? 'nav-item active' : 'nav-item'} onClick={() => setPage('Manage Events')}><CalendarDays/>Manage Events</button>}</nav>
      <div className="side-bottom"><div className="identity-note"><span className="mini-avatar">{userId ? userId.slice(0, 1).toUpperCase() : '?'}</span><span><b>{userId ? `Profile ${userId.slice(0, 9)}` : 'Choose your profile'}</b><small>No sign in required</small></span></div><div className="sidebar-footer"><span><CircleHelp size={15}/> Help center</span><span><Settings2 size={15}/> Settings</span></div><p>© 2027 CampusConnect<br/>Built for campus life.</p></div>
    </aside>
    <main id="top" className="main-area">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark"><GraduationCap size={21}/></span><b>CampusConnect</b></div><div className="crumb"><span>CampusConnect</span><span className="crumb-slash">/</span><b>{page}</b></div><div className="top-actions"><button className="icon-btn" aria-label="Notifications"><Bell size={18}/><i/></button><div className="role-picker"><span>Switch role</span><select value={role} onChange={(e) => switchRole(e.target.value)} aria-label="Switch role"><option>Student</option><option>Organizer</option></select><ChevronDown size={14}/></div></div></header>
      <section className="page-wrap">
        <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CONNECT. PARTICIPATE. CELEBRATE.</div><h1>{page}</h1><p>{role === 'Student' ? page === 'Explore Events' ? 'Find your next campus moment.' : 'Your confirmed event passes, all in one place.' : 'Create events, manage schedules, and connect with your campus.'}</p></div>{role === 'Organizer' && <button className="primary-btn" onClick={startCreate}><Plus size={17}/> Create event</button>}</div>

        <div className="identity-bar"><div className="identity-copy"><span className="identity-icon"><ShieldCheck size={17}/></span><span><b>Active campus profile</b><small>Enter an existing user ID to view registrations or manage events.</small></span></div><div className="identity-form"><input value={idInput} onChange={(e) => setIdInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setIdentity()} placeholder="Existing user ID" aria-label="Existing user ID"/><button onClick={setIdentity}>Use profile</button></div></div>
        {error && <div className="alert error-alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss"><X size={16}/></button></div>}
        {notice && <div className="alert success-alert"><Check size={16}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16}/></button></div>}

        {openPage && role === 'Student' && <>
          <section className="hero"><div className="hero-copy"><span className="hero-kicker"><Sparkles size={14}/> YOUR NEXT GREAT CAMPUS MOMENT</span><h2>Make this semester<br/>one to remember.</h2><p>Meet your people, learn something new, and find the events that make campus feel like yours.</p><button className="hero-cta" onClick={() => document.getElementById('event-browser')?.scrollIntoView({ behavior: 'smooth' })}>Explore what’s on <ArrowDownRight size={16}/></button></div><div className="hero-orbit"><img className="hero-photo" src="/images/event-tech-summit.png" alt="Students at a campus technology summit"/><div className="orbit-ring r1"/><div className="orbit-ring r2"/><div className="hero-sun">CC<span>✦</span></div><div className="orbit-tag tag-one"><CalendarDays size={15}/> Something to look forward to</div><div className="orbit-tag tag-two"><Users size={15}/> Find your community</div><div className="hero-star s-one">✳</div><div className="hero-star s-two">✦</div></div><div className="hero-foot"><span>SPRING SEMESTER 2027</span><span>YOUR CAMPUS, IN FULL COLOR <ArrowUpRight size={13}/></span></div></section>
          <section id="event-browser" className="section-block"><div className="section-head"><div><div className="eyebrow"><span className="eyebrow-line"/> THE GOOD STUFF</div><h2>Find your next thing.</h2></div><span className="result-count">{filtered.length} EVENTS TO EXPLORE</span></div>
            <div className="filter-row"><label className="search-box"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events, places, or ideas..."/></label><label className="select-box"><Filter size={15}/><select value={category} onChange={(e) => setCategory(e.target.value)}><option>All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select><ChevronDown size={14}/></label><label className="select-box"><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option>All events</option><option>Open</option><option>Closed</option></select><ChevronDown size={14}/></label><button className="refresh-btn" onClick={() => refresh()} aria-label="Refresh events">↻</button></div>
            {loading ? <div className="loading-state"><span className="spinner"/> Loading campus events…</div> : filtered.length === 0 ? <div className="empty-state"><div className="empty-mark"><Compass/></div><h3>Nothing on the calendar yet</h3><p>Try another search or check back soon for new events.</p></div> : <div className="event-grid">{filtered.map((event, index) => <EventCard key={uid(event)} event={event} count={counts[uid(event)] || 0} registered={registered.has(uid(event))} index={index} busy={busy === `register-${uid(event)}`} onRegister={() => userId ? act(`register-${uid(event)}`, () => request('/registrations', { method: 'POST', body: JSON.stringify({ user_id: userId, event_id: event.id }) }), 'You’re registered!') : setError('Set your existing user ID before registering.')} onDeregister={() => { const reg = myRegs.find((r) => String(r.event_id) === uid(event)); return reg && act(`register-${uid(event)}`, () => request(`/registrations/${encodeURIComponent(reg.id)}?user_id=${encodeURIComponent(userId)}`, { method: 'DELETE' }), 'Registration cancelled.'); }}/>)}</div>}
          </section>
        </>}

        {role === 'Student' && page === 'My Registrations' && <section className="section-block registrations-section"><div className="section-head"><div><div className="eyebrow"><span className="eyebrow-line"/> YOUR CAMPUS CALENDAR</div><h2>Confirmed event passes.</h2><p className="subcopy">Present your student ID at check-in. Change of plans? You can cancel any time before the event.</p></div><span className="pass-count"><TicketCheck size={16}/>{myRegs.length} ACTIVE {myRegs.length === 1 ? 'PASS' : 'PASSES'}</span></div>{loading ? <div className="loading-state"><span className="spinner"/> Loading registrations…</div> : !userId ? <div className="empty-state"><div className="empty-mark"><TicketCheck/></div><h3>Choose your campus profile</h3><p>Enter your existing user ID above to see your registrations.</p></div> : myRegs.length === 0 ? <div className="empty-state"><div className="empty-mark"><TicketCheck/></div><h3>Your next campus moment is waiting</h3><p>You haven’t registered for an event yet.</p><button className="primary-btn" onClick={() => setPage('Explore Events')}>Browse events <ArrowUpRight size={15}/></button></div> : <div className="pass-list">{myRegs.map((reg) => { const event = events.find((e) => String(e.id) === String(reg.event_id)); if (!event) return null; return <div className="pass-card" key={reg.id}><div className="pass-date"><b>{eventDate(event) ? new Date(`${String(eventDate(event)).slice(0, 10)}T12:00:00`).getDate() : '—'}</b><span>{eventDate(event) ? new Date(`${String(eventDate(event)).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : 'TBD'}</span></div><div className="pass-info"><span className="category-pill">{event.category || 'Campus event'}</span><h3>{eventName(event)}</h3><p><MapPin size={14}/>{event.location || 'Location to be announced'} <span>·</span><Clock3 size={14}/>{eventStart(event) || 'Time to be announced'}</p></div><div className="pass-actions"><span className="confirmed"><Check size={13}/> CONFIRMED</span><button disabled={busy === `cancel-${reg.id}`} onClick={() => act(`cancel-${reg.id}`, () => request(`/registrations/${encodeURIComponent(reg.id)}?user_id=${encodeURIComponent(userId)}`, { method: 'DELETE' }), 'Registration cancelled.')} className="text-danger">Cancel pass</button></div></div>; })}</div>}</section>}

        {role === 'Organizer' && page === 'Manage Events' && <><div className="stats-grid"><Stat icon={<CalendarDays/>} label="EVENTS CREATED" value={myEvents.length} detail="In your workspace"/><Stat icon={<Users/>} label="TOTAL REGISTRATIONS" value={myEvents.reduce((sum, e) => sum + (counts[uid(e)] || 0), 0)} detail="Across your events"/><Stat icon={<Sparkles/>} label="UPCOMING EVENTS" value={myEvents.filter((e) => !eventDate(e) || new Date(eventDate(e)) >= new Date(new Date().toDateString())).length} detail="Still on the horizon"/></div>
          <section className="section-block organizer-list"><div className="section-head"><div><div className="eyebrow"><span className="eyebrow-line"/> YOUR WORKSPACE</div><h2>My created events.</h2><p className="subcopy">Keep an eye on your events and the people who are coming.</p></div><button className="outline-btn" onClick={() => refresh()}><span>↻</span> Refresh</button></div>
            {!userId ? <div className="empty-state"><div className="empty-mark"><Users/></div><h3>Choose your organizer profile</h3><p>Enter the organizer’s existing user ID above to manage its events.</p></div> : loading ? <div className="loading-state"><span className="spinner"/> Loading your events…</div> : myEvents.length === 0 ? <div className="empty-state"><div className="empty-mark"><CalendarDays/></div><h3>Your next event starts here</h3><p>Create an event to bring your campus community together.</p><button className="primary-btn" onClick={startCreate}><Plus size={16}/> Create event</button></div> : <div className="table-wrap"><table><thead><tr><th>EVENT</th><th>DATE &amp; LOCATION</th><th>REGISTRATIONS</th><th>STATUS</th><th>MANAGE</th></tr></thead><tbody>{myEvents.map((event) => <tr key={uid(event)}><td><div className="table-event"><div className="table-thumb" style={{ backgroundImage: eventImage(event) ? `url("${eventImage(event)}")` : undefined }}><CalendarDays size={17}/></div><span><b>{eventName(event)}</b><small>{event.category || 'Campus event'}</small></span></div></td><td>{dateText(eventDate(event))}<small className="cell-sub">{event.location || 'Location not set'}</small></td><td><button className="count-link" onClick={() => loadRoster(uid(event))}><Users size={14}/>{counts[uid(event)] || 0} students <span>View list</span></button></td><td><span className={`status-pill ${['open', 'active', null, undefined].includes(event.status) ? 'is-open' : 'is-closed'}`}><i/>{['open', 'active', null, undefined].includes(event.status) ? 'Open' : 'Closed'}</span></td><td><div className="row-actions"><button title="Edit event" onClick={() => startEdit(event)}><Edit3 size={15}/></button><button title={['open', 'active', null, undefined].includes(event.status) ? 'Close registration' : 'Reopen registration'} onClick={() => act(`toggle-${uid(event)}`, () => request(`/events/${encodeURIComponent(uid(event))}`, { method: 'PATCH', body: JSON.stringify({ status: ['open', 'active', null, undefined].includes(event.status) ? 'closed' : 'open' }) }), 'Event status updated.')}><X size={15}/></button><button className="delete-icon" title="Delete event" onClick={() => { if (window.confirm(`Delete “${eventName(event)}” and its registrations?`)) act(`delete-${uid(event)}`, () => request(`/events/${encodeURIComponent(uid(event))}`, { method: 'DELETE' }), 'Event deleted.'); }}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>}</section>
          {selectedEvent && <section className="section-block roster-section"><div className="section-head"><div><div className="eyebrow"><span className="eyebrow-line"/> EVENT PARTICIPATION</div><h2>Registered students <span className="roster-total">{roster.length}</span></h2><p className="subcopy">Student information is loaded from the related users record when available.</p></div><div className="roster-actions"><button className="outline-btn" disabled={!roster.length} onClick={exportRoster}><Download size={15}/> Export CSV</button><button className="icon-btn close-roster" onClick={() => setSelectedEvent('')} aria-label="Close roster"><X size={16}/></button></div></div>{busy === 'roster' ? <div className="loading-state"><span className="spinner"/> Loading students…</div> : roster.length === 0 ? <div className="empty-inline">No registrations for this event yet.</div> : <div className="table-wrap"><table><thead><tr><th>STUDENT</th><th>STUDENT ID</th><th>DEPARTMENT</th><th>YEAR</th><th>EMAIL</th></tr></thead><tbody>{roster.map((r) => { const p = person(r); return <tr key={r.id || r.user_id}><td><div className="student-cell"><span className="student-avatar">{String(p.name || p.full_name || r.user_id || '?').slice(0, 1).toUpperCase()}</span><b>{p.name || p.full_name || 'Student'}</b></div></td><td>{p.student_id || p.id || r.user_id || '—'}</td><td>{p.department || '—'}</td><td>{p.year || '—'}</td><td>{p.email || '—'}</td></tr>; })}</tbody></table></div>}</section>}</>}
        <footer className="page-footer"><span>© 2027 CampusConnect · Made for campus life</span><span>Need a hand? <b>Visit the help center</b></span></footer>
      </section>
    </main>
    {modal && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setModal(false)}><form className="event-modal" noValidate onSubmit={saveEvent}><div className="modal-head"><div><div className="eyebrow"><span className="eyebrow-line"/> EVENT DETAILS</div><h2>{editing ? 'Edit event' : 'Create new event'}</h2></div><button type="button" className="icon-btn" onClick={() => setModal(false)} aria-label="Close"><X size={17}/></button></div><div className="form-grid"><label className="wide">Event name<input maxLength="160" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Give your event a name"/></label><label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label><label>Maximum participants<input type="number" min="1" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} placeholder="No limit"/></label><label>Event date<input type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })}/></label><label>Registration deadline<input type="date" value={form.registration_deadline} onChange={(e) => setForm({ ...form, registration_deadline: e.target.value })}/></label><label>Start time<input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })}/></label><label>End time<input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })}/></label><label className="wide">Location<input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Building, room, or online"/></label><label className="wide">Banner image URL<input type="text" inputMode="url" value={form.banner_url} onChange={(e) => setForm({ ...form, banner_url: e.target.value })} placeholder="https://… (optional)"/></label><label className="wide">Description<textarea rows="4" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What should students know?"/></label></div><div className="modal-foot"><button type="button" className="outline-btn" onClick={() => setModal(false)}>Cancel</button><button type="submit" className="primary-btn" disabled={busy === 'save'}>{busy === 'save' ? 'Saving…' : <>{editing ? 'Save changes' : 'Create event'} <ArrowUpRight size={15}/></>}</button></div></form></div>}
  </div>;
}

function Stat({ icon, label, value, detail }) { return <div className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="stat-label">{label}</span></div><div className="stat-value">{value}</div><div className="stat-detail"><span className="stat-trend"><ArrowUpRight size={13}/></span>{detail}</div></div>; }
function EventCard({ event, count, registered, index, busy, onRegister, onDeregister }) {
  const open = ['open', 'active', null, undefined].includes(event.status);
  const remaining = event.capacity == null ? null : Math.max(0, n(event.capacity) - count);
  const full = remaining === 0;
  const dateValue = eventDate(event);
  const date = dateValue ? new Date(`${String(dateValue).slice(0, 10)}T12:00:00`) : null;
  const banner = eventImage(event);
  const colors = ['lavender', 'peach', 'mint', 'blue', 'rose', 'gold'];
  return <article className="event-card"><div className={`event-art art-${colors[index % colors.length]}`} style={banner ? { backgroundImage: `linear-gradient(180deg,rgba(14,25,47,.05),rgba(14,25,47,.26)),url("${banner}")` } : undefined}><span className="art-orb orb-a"/><span className="art-orb orb-b"/><span className="art-glyph">{index % 2 ? '✳' : '✦'}</span><span className="event-tag">{event.category || 'Campus event'}</span>{date && <div className="date-stamp"><b>{date.getDate()}</b><span>{date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</span></div>}</div><div className="event-card-body"><div className="event-meta"><span><CalendarDays size={14}/>{dateText(dateValue)}</span><span className="meta-dot">·</span><span><Clock3 size={14}/>{eventStart(event) || 'Time TBD'}</span></div><h3>{eventName(event)}</h3><p className="event-description">{event.description || 'Join your campus community for this upcoming event.'}</p><div className="event-location"><MapPin size={14}/>{event.location || 'Campus location to be announced'}</div><div className="event-card-bottom"><div className={`seat-info ${full ? 'sold-out' : ''}`}><Users size={15}/><b>{remaining == null ? count : remaining}</b><span>{remaining == null ? 'registered' : 'seats left'}</span></div>{registered ? <button className="registered-btn" onClick={onDeregister} disabled={busy}><Check size={15}/>{busy ? 'Working…' : 'Registered'}</button> : <button className="card-btn" onClick={onRegister} disabled={busy || !open || full}><span>{busy ? 'Working…' : !open ? 'Closed' : full ? 'Full' : 'Register'}</span>{!busy && !full && open && <ArrowUpRight size={15}/>}</button>}</div></div></article>;
}

export default App;
