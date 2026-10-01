export function resolveOrigin(nodes, qrStart, kioskId) {
  const configuredId = qrStart || kioskId;
  const node = nodes.find((item) => item.id === configuredId) || null;
  if (qrStart && !node) return { node: null, message: 'QR-код содержит неизвестную начальную точку. Выберите своё местоположение.' };
  if (kioskId && !qrStart && !node) return { node: null, message: 'Настроенная kiosk-точка не найдена. Выберите своё местоположение.' };
  return { node, message: node ? `Начало: ${node.name}` : 'Выберите начальную точку для маршрута.' };
}
