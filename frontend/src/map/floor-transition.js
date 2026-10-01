/** @param {{wrapper: HTMLElement, image: HTMLImageElement, src: string, alt: string}} options */
export function updateFloorImage(options) {
  const { wrapper, image, src, alt } = options;
  image.alt = alt;
  if (image.getAttribute('src') === src) return;
  wrapper.classList.add('is-floor-changing');
  const finish = () => requestAnimationFrame(() => wrapper.classList.remove('is-floor-changing'));
  image.addEventListener('load', finish, { once: true });
  image.addEventListener('error', finish, { once: true });
  image.src = src;
}
