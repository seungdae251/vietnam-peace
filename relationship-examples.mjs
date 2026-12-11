// A small, shared case lets readers compare the same evidence in three layouts.
const caseEvents = ['e-mylai', 'e-sonmy-reunion-2008', 'e-us-mylai-recording'];
const casePeople = ['p-do-ba', 'p-larry-colburn', 'p-thompson', 'p-van-anh-vo'];
const caseWork = 'arc-mylai-folkways';

export function sonMyCase(data, graph) {
  const events = caseEvents.map(id => data.events.find(event => event.id === id));
  const people = casePeople.map(id => data.people.find(person => person.id === id));
  const work = data.sources.find(source => source.id === caseWork);
  const nodes = new Map([...events, ...people, work].map(record => [record.id, record]));
  const links = [];
  for (const edge of graph.edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) continue;
    if (edge.type === 'person') {
      links.push({...edge, caption:'caseAppears', eventId:edge.from});
    } else if (edge.eventId && caseEvents.includes(edge.eventId)) {
      links.push(edge);
    } else if (caseEvents.includes(edge.from) && caseEvents.includes(edge.to)) {
      links.push({...edge, eventId:edge.to});
    }
  }
  // These roles are stated in the Folkways catalogue entry for this recording.
  const release = events.find(event => event.workSourceId === caseWork);
  links.push(
    {from:release.id, to:work.id, caption:'caseReleased', sourceIds:[work.id], eventId:release.id},
    {from:work.id, to:'e-mylai', caption:'caseSubject', sourceIds:[work.id], eventId:release.id},
    {from:work.id, to:'p-van-anh-vo', caption:'casePerformed', sourceIds:[work.id], eventId:release.id},
    {from:work.id, to:'p-thompson', caption:'caseRemembers', sourceIds:[work.id], eventId:release.id}
  );
  return {events, people, work, nodes, links};
}

export function mountRelationshipExamples(root, {data, graph, u, esc, label, date, safeURL, state}) {
  const {events, people, work, nodes, links} = sonMyCase(data, graph);
  const sources = new Map(data.sources.map(s => [s.id, s]));
  const modes = ['caseNetwork','caseMatrix','caseTimeline'];
  const kind = id => id === caseWork ? 'caseWork' : caseEvents.includes(id) ? 'boardKind_event' : 'boardKind_person';
  const name = id => esc(nodes.get(id).displayName || nodes.get(id).title);
  const caption = edge => edge.caption ? u(edge.caption) : label(edge.type);
  function record(id) {
    if (id === work.id) return `<a href="${safeURL(work.url)}" target="_blank" rel="noopener noreferrer">${name(id)} ↗</a>`;
    return `<button type="button" class="text-button" ${caseEvents.includes(id) ? 'data-record' : 'data-person'}="${esc(id)}">${name(id)}</button>`;
  }
  function evidence(edge, summary = u('visualEvidence')) {
    const items = edge.sourceIds.map(id => sources.get(id));
    return `<details class="case-evidence"><summary>${summary}</summary><ul>${items.map(s =>
      `<li><a href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a></li>`).join('')}</ul></details>`;
  }
  function connection(edge) {
    return `<li>${record(edge.from)} <span class="case-verb">→ ${caption(edge)} →</span> ${record(edge.to)}${evidence(edge)}</li>`;
  }
  function network() {
    const focus = state.focus;
    const edges = links.filter(edge => edge.from === focus || edge.to === focus);
    return `<p>${u('caseNetworkHint')}</p><label class="case-picker">${u('caseFocus')}
      <select data-case-focus>${[...nodes.keys()].map(id => `<option value="${esc(id)}" ${focus===id ? 'selected' : ''}>${name(id)}</option>`).join('')}</select></label>
      <div class="case-network"><div class="case-hub"><small>${u(kind(focus))}</small>${record(focus)}</div>
      <ul class="case-spokes">${edges.map(edge => {
        const outgoing = edge.from === focus;
        const other = outgoing ? edge.to : edge.from;
        return `<li><span class="case-verb">${outgoing ? '→' : '←'} ${caption(edge)}</span>
          <button type="button" class="case-neighbour" data-case-node="${esc(other)}">${name(other)}</button>
          ${evidence(edge)}</li>`;
      }).join('')}</ul></div>`;
  }
  function matrix() {
    const periods = [u('case1968'),u('case2008'),u('case2022')];
    return `<p>${u('caseMatrixHint')}</p><div class="case-table-wrap" tabindex="0" role="region" aria-label="${u('caseMatrix')}"><table class="case-matrix">
      <thead><tr><th scope="col">${u('caseParticipants')}</th>${events.map((e, i) => `<th scope="col"><time>${esc(e.date.slice(0,4))}</time><br>${periods[i]}</th>`).join('')}</tr></thead>
      <tbody>${[...people, work].map(row => `<tr><th scope="row">${record(row.id)}</th>${events.map(e => {
        const edges = links.filter(edge => (edge.from === row.id || edge.to === row.id)
          && (edge.eventId === e.id || edge.from === e.id || edge.to === e.id));
        // Columns show the relation in this event. Keep the other endpoint in the cell.
        return `<td>${edges.length ? edges.map(edge => {
          const other = edge.from === row.id ? edge.to : edge.from;
          const text = other === e.id ? caption(edge) : `${name(edge.from)} → ${caption(edge)} → ${name(edge.to)}`;
          return evidence(edge,text);
        }).join('') : '—'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function timeline() {
    return `<p>${u('caseTimelineHint')}</p><ol class="case-time">${events.map(e =>
      `<li><time datetime="${esc(e.date)}">${date(e)}</time><h4>${record(e.id)}</h4><p>${esc(e.summary)}</p>
      <ul>${links.filter(edge => edge.eventId===e.id && edge.caption!=='caseAppears').map(connection).join('')}</ul></li>`).join('')}</ol>`;
  }
  root.innerHTML = `<summary>${u('caseTitle')}</summary><div class="case-body">
    <div class="case-modes" role="group" aria-label="${u('caseTitle')}">${modes.map(key =>
      `<button class="outline-button" data-case-mode="${key}" type="button">${u(key)}</button>`).join('')}</div>
    <div class="case-panel"></div></div>`;
  root.open = state.open;
  function paint() {
    root.querySelectorAll('[data-case-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.caseMode === state.mode)));
    root.querySelector('.case-panel').innerHTML = state.mode === 'caseMatrix' ? matrix() : state.mode === 'caseTimeline' ? timeline() : network();
  }
  root.addEventListener('toggle', () => { state.open = root.open; });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-case-mode], [data-case-node]');
    if (!button) return;
    if (button.dataset.caseMode) state.mode = button.dataset.caseMode;
    if (button.dataset.caseNode) state.focus = button.dataset.caseNode;
    paint();
    if (button.dataset.caseNode) root.querySelector('[data-case-focus]').focus({preventScroll:true});
  });
  root.addEventListener('change', event => {
    if (!event.target.matches('[data-case-focus]')) return;
    state.focus = event.target.value;
    paint();
    root.querySelector('[data-case-focus]').focus({preventScroll:true});
  });
  paint();
}
