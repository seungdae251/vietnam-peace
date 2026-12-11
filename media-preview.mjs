import {mediaURL, renderMedia} from './media.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]
));

// A photograph attached to a broad collection applies only to identified events.
export function indexPreviews(data) {
  const index = new Map();
  const byId = new Map(data.sources.map(s => [s.id, s]));
  const visualGenres = ['photography', 'art-catalog', 'film-catalog'];
  const featured = new Map();
  for (const event of data.events) {
    for (const id of [event.imageSourceId, event.workSourceId].filter(Boolean)) {
      if (!featured.has(id)) featured.set(id, []);
      featured.get(id).push(event);
    }
  }
  for (const source of data.sources) {
    const stories = featured.get(source.id) || [];
    if (!stories.length && !source.media?.length && !source.hasVisuals && !source.contextMediaSourceIds?.length && !visualGenres.includes(source.genre)) continue;
    index.set(source.id, [{
      source, story: source.visualNote || source.note,
      contextOnly: !stories.length && !source.hasVisuals && !source.media?.length && !visualGenres.includes(source.genre),
      graphic: Boolean(source.graphicImage || stories.some(e => e.graphicImage)),
    }]);
  }
  for (const source of data.sources) {
    for (const id of source.contextMediaSourceIds || []) {
      const related = byId.get(id);
      if (related?.media?.length) index.get(source.id).push({source: related, context: true, graphic: Boolean(related.graphicImage)});
    }
  }
  for (const event of data.events) {
    const ids = new Set([event.imageSourceId, event.workSourceId].filter(Boolean));
    for (const source of data.sources) {
      const depictedEvents = source.visualEventIds || source.relatedEventIds;
      if ((source.media?.length || source.hasVisuals) && depictedEvents?.includes(event.id)) ids.add(source.id);
    }
    const entries = [];
    for (const id of ids) {
      const source = byId.get(id);
      if (!source) continue;
      const story = id === event.workSourceId ? event.workStory : id === event.imageSourceId ? event.imageStory : source.visualNote || source.note;
      entries.push({source, story, graphic: Boolean(event.graphicImage || index.get(id)?.[0]?.graphic)});
    }
    if (event.media?.length) entries.push({source: event, graphic: Boolean(event.graphicImage)});
    if (entries.length) index.set(event.id, entries);
  }
  return index;
}

export function previewContent(entries, language, t) {
  return entries.map(({source, story, graphic, context, contextOnly}) => {
    const link = mediaURL(source.url);
    const media = source.media || [];
    const safeImages = graphic ? [] : media.filter(item => !item.sensitive && !item.graphicImage);
    const notice = graphic || media.some(item => item.sensitive || item.graphicImage)
      ? 'mediaGraphicNotice' : !safeImages.length && !contextOnly ? 'mediaHeldBySource' : null;
    return `<div class="preview-material">
      ${context ? `<small class="context-label">${escape(t('mediaRelatedContext'))}</small>` : ''}<strong>${escape(source.title)}</strong>
      ${source.publisher ? `<small>${escape(source.publisher)}</small>` : ''}
      ${story ? `<p>${escape(story)}</p>` : ''}
      ${notice ? `<p class="preview-notice">${escape(t(notice))}</p>` : ''}
      ${safeImages.map(item => renderMedia(item, language, t)).join('')}
      ${link && !safeImages.some(item => item.sourceUrl === source.url) ? `<a href="${escape(link)}" target="_blank" rel="noopener noreferrer">${escape(t('mediaOpenMaterial'))} ↗</a>` : ''}
    </div>`;
  }).join('');
}

// Native disclosure provides a touch control and exposes expanded state to assistive technology.
export function installPreviews(root, render) {
  let active, pinned = false;
  const disclosure = target => target?.closest?.('[data-preview-host]')?.querySelector(':scope > .media-preview');
  function close() {
    if (active) active.open = false;
    active = null;
    pinned = false;
  }
  function open(details) {
    if (!details || details === active) return;
    close();
    active = details;
    const content = details.querySelector('.preview-content');
    if (!content.hasChildNodes()) content.innerHTML = render(details.dataset.preview);
    details.open = true;
  }
  root.addEventListener('pointerover', e => {
    const details = disclosure(e.target);
    if (e.pointerType !== 'touch' && details && disclosure(e.relatedTarget) !== details) open(details);
  });
  root.addEventListener('pointerout', e => {
    const details = disclosure(e.target);
    if (e.pointerType !== 'touch' && details === active && details && !pinned &&
        disclosure(e.relatedTarget) !== details && !details.contains(root.activeElement)) close();
  });
  root.addEventListener('focusin', e => {
    const details = disclosure(e.target);
    if (details && e.target.matches(':focus-visible')) open(details);
  });
  root.addEventListener('focusout', e => {
    if (active && disclosure(e.target) === active && disclosure(e.relatedTarget) !== active && !pinned) close();
  });
  root.addEventListener('click', e => {
    const details = e.target.closest?.('.media-preview > summary')?.parentElement;
    if (details) {
      e.preventDefault();
      if (details === active && pinned) close();
      else { open(details); pinned = true; }
    } else if (active && !active.contains(e.target)) close();
  });
  root.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !active?.isConnected) return;
    e.preventDefault();
    if (active.contains(root.activeElement)) active.querySelector('summary').focus();
    close();
  });
  return close;
}
