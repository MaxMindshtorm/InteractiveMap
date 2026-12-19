const COOKIE_NAME = 'destinationNode';

function writeDestination(value, seconds) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(value)}; max-age=${seconds}; path=/; SameSite=Lax${secure}`;
}

/** @param {string} nodeId */
export function setDestinationCookie(nodeId) {
  writeDestination(nodeId, 14400);
}

/** @returns {string|null} */
export function getDestinationCookie() {
  const entry = document.cookie.split('; ').find((value) => value.startsWith(`${COOKIE_NAME}=`));
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(COOKIE_NAME.length + 1));
  } catch {
    clearDestinationCookie();
    return null;
  }
}

export function clearDestinationCookie() {
  writeDestination('', 0);
}
