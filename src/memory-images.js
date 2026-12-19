import { escape, icon } from './ui.js';

// Only the published local collection has companion thumbnails. An imported
// CSV with another image URL must not fetch the full image for every marker.
export function thumbnailFor(event) {
  return event.image === `assets/memories/${event.id}.webp`
    ? `assets/memories/thumbs/${event.id}.webp` : '';
}

function webAddress(value) {
  if (!value) return '';
  try {
    const url = new URL(value, document.baseURI);
    if (url.protocol === 'https:' || url.protocol === 'http:') return escape(value);
  } catch { /* Keep the memory readable if a CSV link is malformed. */ }
  return '';
}

function attribution(event) {
  const source = webAddress(event.imageSource);
  const original = webAddress(event.imageOriginal);
  const label = event.imageKind === 'scene' ? 'Scene' : 'Related image';
  const via = source.startsWith('https://assassinscreedwiki.accesstheanimus.com/') ? 'Assassin’s Creed Wiki' : 'Source';
  return `<figcaption>
    <div class="memory-credit">
      <span>${label}</span> ${escape(event.imageWork || event.game)}
      ${event.imageKind === 'subject' ? `<p>${escape(event.imageAlt)}</p>` : ''}
      <small>Image credit · ${escape(event.imageCredit)}</small>
    </div>
    <div class="image-links">
      ${source ? `<a class="image-source" href="${source}" target="_blank" rel="noopener noreferrer">${via} ${icon('up-right')}</a>` : ''}
      ${original ? `<a class="image-original" href="${original}" target="_blank" rel="noopener noreferrer">Original image ${icon('up-right')}</a>` : ''}
    </div>
  </figcaption>`;
}

export function memoryFigure(event) {
  const image = webAddress(event.image);
  if (!image) return '';
  const thumb = thumbnailFor(event);
  return `<figure class="memory-figure">
    <a class="memory-enlarge" href="${image}" target="_blank" rel="noopener noreferrer">
      <img class="memory-art" src="${image}" alt="${escape(event.imageAlt || event.title)}" data-fallback="${escape(thumb)}" decoding="async">
      <span>View full size ${icon('up-right')}</span>
    </a>
    ${event.imageCredit ? attribution(event) : ''}
  </figure>`;
}

export function recoverMemoryImage(image) {
  const figure = image.closest('.memory-figure');
  const fallback = image.dataset.fallback;
  if (fallback) {
    delete image.dataset.fallback;
    image.closest('a').replaceWith(image);
    image.src = fallback;
  } else {
    figure.hidden = true;
  }
}
