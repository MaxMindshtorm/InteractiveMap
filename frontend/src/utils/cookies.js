const COOKIE_NAME = 'destinationNode';

/** @param {string} nodeId */
export function setDestinationCookie(nodeId) {
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(nodeId)}; max-age=14400; path=/; SameSite=Lax`;
}

/** @returns {string|null} */
export function getDestinationCookie() {
  const entry = document.cookie.split('; ').find((value) => value.startsWith(`${COOKIE_NAME}=`));
  return entry ? decodeURIComponent(entry.slice(COOKIE_NAME.length + 1)) : null;
}

export function clearDestinationCookie() {
  document.cookie = `${COOKIE_NAME}=; max-age=0; path=/; SameSite=Lax`;
}
