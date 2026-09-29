export function createMapData() {
  return { floors: [], nodes: [], edges: [], specialists: [] };
}

/** @param {ReturnType<typeof createMapData>} data @param {object} payload */
export function assignMapData(data, payload) {
  data.floors = Array.isArray(payload.floors) ? payload.floors : [];
  data.nodes = Array.isArray(payload.nodes) ? payload.nodes : [];
  data.edges = Array.isArray(payload.edges) ? payload.edges : [];
  data.specialists = Array.isArray(payload.specialists) ? payload.specialists : [];
  return data;
}
