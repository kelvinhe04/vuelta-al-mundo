// Mares y océanos por cajas [sur, norte, oeste, este]; gana la primera que contiene el punto
const M = [
  ['Mar de Azov', [45.2, 47.3, 34.8, 39.3]], ['Mar de Mármara', [40.3, 41.1, 26.7, 29.9]], ['Mar Negro', [40.9, 47, 27.4, 41.8]], ['Mar Caspio', [36.5, 47.2, 46.5, 54.8]],
  ['Mar Rojo', [12.5, 30, 32.2, 43.3]], ['Golfo de Adén', [10.3, 15.2, 43.2, 51.3]], ['Golfo Pérsico', [23.8, 30.6, 47.6, 56.4]], ['Golfo de Omán', [22.3, 26.8, 56.4, 61.7]],
  ['Mar Egeo', [35.4, 41, 22.8, 28.3]], ['Mar Adriático', [41.8, 45.9, 12, 19.7], [40.1, 41.8, 15.8, 19.7]], ['Mar Jónico', [36, 40.1, 15.7, 22.8]], ['Mar Tirreno', [38, 42.8, 9.6, 16.2]], ['Mar Mediterráneo', [30.2, 41.6, -5.6, 36.3], [41.6, 44.5, 2.9, 10.6]],
  ['Golfo de Botnia', [60.4, 66, 16.8, 25.6]], ['Mar Báltico', [53.8, 60.8, 9.9, 30.3]], ['Canal de la Mancha', [48.6, 51, -5.5, 1.8]], ['Mar de Irlanda', [51.9, 54.8, -6.3, -2.9]], ['Mar del Norte', [51, 61, -3.4, 9.9]], ['Golfo de Vizcaya', [43.2, 48, -9, -.8]],
  ['Mar Blanco', [63.7, 67.5, 32, 41]], ['Mar de Barents', [68, 80, 16, 57]], ['Mar de Noruega', [61, 72, -8, 16]], ['Mar de Kara', [68, 81, 57, 100]], ['Mar de Láptev', [70, 80, 100, 140]], ['Mar de Siberia Oriental', [69, 77, 140, 180]], ['Mar de Chukotka', [66, 76, -180, -157]], ['Mar de Beaufort', [69, 76, -157, -122]],
  ['Bahía de Hudson', [51, 65, -95, -76]], ['Bahía de Baffin', [68, 78, -80, -52]], ['Mar del Labrador', [53, 66, -64, -44]], ['Mar de Groenlandia', [70, 82, -22, 16]], ['Golfo de San Lorenzo', [45.6, 51, -66, -57]],
  ['Golfo de México', [18, 30.8, -98, -83.4], [23.2, 30.8, -83.4, -81]], ['Golfo de Panamá', [7.2, 9.1, -80.6, -77.8]], ['Mar Caribe', [9.1, 22, -83.4, -60.6], [15.6, 21.8, -88.9, -83.4], [10.6, 15.6, -84, -83.4], [8, 9.1, -77.6, -76]],
  ['Golfo de California', [28, 31.8, -114.9, -111], [24.6, 28, -112, -108.3], [23, 24.6, -109.9, -106.5]], ['Golfo de Alaska', [55, 61, -153, -134]], ['Mar de Bering', [52.5, 66, 162, 180], [53.5, 66, -180, -157]], ['Mar de Ojotsk', [45, 62, 142.6, 156.2], [53, 62, 135, 142.6]],
  ['Mar del Japón', [34.8, 51.5, 128, 141.6]], ['Mar Amarillo', [32, 41, 117.5, 126.8]], ['Mar de la China Oriental', [24.8, 33.5, 119, 129.6]], ['Golfo de Tailandia', [6.5, 13.6, 99, 104.8]], ['Golfo de Tonkín', [17, 21.9, 105.5, 109.8]], ['Mar de la China Meridional', [0, 23.5, 103.6, 120.4]],
  ['Mar de Joló', [5.8, 11.8, 117.5, 122.8]], ['Mar de Célebes', [1, 7, 117.8, 125.4]], ['Mar de Filipinas', [6, 34, 122.4, 144.5]], ['Mar de Java', [-7, -2.8, 106, 116.4]], ['Mar de Banda', [-8.2, -3, 122.6, 132.8]], ['Mar de Arafura', [-11.4, -5, 132.8, 142]], ['Mar de Timor', [-14.5, -8.4, 123, 132.8]], ['Golfo de Carpentaria', [-17.7, -11.4, 135, 142]],
  ['Mar del Coral', [-25, -10, 144, 163]], ['Mar de Tasmania', [-46, -28, 149.5, 173.5]], ['Gran Bahía Australiana', [-37, -31.4, 124, 137]], ['Mar de Andamán', [5.6, 17.5, 92.8, 98.8]], ['Golfo de Bengala', [6, 22.5, 80, 92.8]], ['Mar Arábigo', [6, 25.5, 51.3, 77.2]], ['Canal de Mozambique', [-25.5, -11.8, 35, 46]],
  ['Golfo de Guinea', [-1, 6.5, -8, 10]], ['Río de la Plata', [-36.2, -33.9, -58.6, -55]], ['Mar Argentino', [-55, -36.2, -66.5, -56.5]], ['Pasaje de Drake', [-63, -56, -70, -55]], ['Mar del Scotia', [-61, -53, -55, -26]], ['Mar de Weddell', [-78, -62.5, -60, -15]], ['Mar de Ross', [-78.5, -70, 160, 180], [-78.5, -70, -180, -150]],
];
const OCEANOS = ['Océano Pacífico', 'Océano Atlántico', 'Océano Índico', 'Océano Ártico', 'Océano Antártico'];
export function mar(a, o) {
  for (const [n, ...cajas] of M) if (cajas.some(([s, t, w, e]) => a >= s && a <= t && o >= w && o <= e)) return n;
  if (a > 68) return 'Océano Ártico'; if (a < -60) return 'Océano Antártico';
  if (o >= 146 || o < -100 || (a >= -9 && o >= 116) || (a > 0 && o >= 100)) return 'Océano Pacífico';
  if (o >= 20) return 'Océano Índico';
  if (o < -67 && a < 0) return 'Océano Pacífico'; if (o < -77 && a < 9) return 'Océano Pacífico'; if (o < -83.4 && a < 16) return 'Océano Pacífico'; if (o < -92 && a < 19) return 'Océano Pacífico';
  return 'Océano Atlántico';
}
export const MARES = [...M.map(([n]) => n), ...OCEANOS];
