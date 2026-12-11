import {project} from './map-core.mjs';

// Both renderers use Web Mercator. The archive world is 1000 units wide,
// while Google Maps uses a 256-pixel world at zoom zero.
export function geographicCamera(view, width) {
  const x = (view.x + view.w / 2) / 1000;
  const y = (view.y + view.h / 2) / 1000;
  return {
    center: {
      lat: Math.max(-85, Math.min(85, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI)),
      lng: ((x * 360 % 360) + 360) % 360 - 180,
    },
    zoom: Math.max(0, Math.min(21, Math.log2(width * 1000 / (256 * view.w)))),
  };
}

export function archiveViewport({center, zoom}, width, height) {
  const {x, y} = project(center);
  const w = width * 1000 / (256 * 2 ** zoom), h = w * height / width;
  return {x:x - w / 2, y:y - h / 2, w, h};
}

export function googlePinLink(place) {
  if (!place) return null;
  const url = new URL('https://www.google.com/maps/search/');
  url.search = new URLSearchParams({api:'1', query:place.lat.toFixed(6) + ',' + place.lng.toFixed(6)});
  return url.href;
}
