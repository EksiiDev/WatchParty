import { translations } from '../shared/i18n';
import { usePlayerStore } from './store/player-store';

export const labels = {
  tr: {
    ...translations.tr,
    idle: 'Yayın bekleniyor', liveTab: 'Canlı', streamsTab: 'Akış', manualTab: 'Manuel',
    worker: 'İşleme', workerOn: 'Worker', workerOff: 'Ana iş parçacığı',
    noSamples: 'Oynatma verileri bekleniyor', noSource: 'Yayın açılmadı',
    startHint: 'Kaynak sekmedeki WatchParty düğmesini kullanın veya bir yayın adresi girin.',
    title: 'Yayın adı', optional: 'İsteğe bağlı', downloaded: 'M3U dosyası indirildi',
    inspector: 'Bilgi paneli', libraries: 'Kullanılan kütüphaneler', space: 'Boşluk',
    retryHint: 'Bağlantıyı kontrol edip yayını yeniden yükleyin.',
    exportsHint: 'Dışa aktarma yalnızca yayın adresini içerir. Adres erişim bilgileri içerebilir.',
    active: 'Seçili', chart: 'Gecikme ve arabellek süresi, saniye',
  },
  en: {
    ...translations.en,
    idle: 'Waiting for stream', liveTab: 'Live', streamsTab: 'Streams', manualTab: 'Manual',
    worker: 'Processing', workerOn: 'Worker', workerOff: 'Main thread',
    noSamples: 'Waiting for playback data', noSource: 'No stream open',
    startHint: 'Use the WatchParty button in the source tab or enter a stream URL.',
    title: 'Stream title', optional: 'Optional', downloaded: 'M3U file downloaded',
    inspector: 'Inspector', libraries: 'Libraries', space: 'Space',
    retryHint: 'Check your connection and reload the stream.',
    exportsHint: 'Exports contain only the stream URL, which may include access information.',
    active: 'Selected', chart: 'Latency and buffered time in seconds',
  },
};

export function useLabels() {
  return labels[usePlayerStore((state) => state.settings.language)];
}
