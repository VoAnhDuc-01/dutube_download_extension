/**
 * YouTube Downloader Pro - Main World Interceptor & Stream Sniffer
 * Runs in YouTube's main JavaScript context at document_start
 * Intercepts real media streams directly from YouTube's player without requiring login
 */

(function () {
  'use strict';

  // Global store for captured stream URLs
  window.__YT_EXT_CAPTURED_STREAMS = window.__YT_EXT_CAPTURED_STREAMS || {};
  const captured = window.__YT_EXT_CAPTURED_STREAMS;

  // Known itag definitions
  const ITAG_MAP = {
    18: { quality: '360p (Đủ tiếng)', container: 'mp4', hasAudio: true, hasVideo: true, desc: 'MP4 360p xem ngay' },
    22: { quality: '720p (Đủ tiếng)', container: 'mp4', hasAudio: true, hasVideo: true, desc: 'MP4 720p chuẩn HD' },
    137: { quality: '1080p (Full HD)', container: 'mp4', hasAudio: false, hasVideo: true, desc: 'Luồng hình ảnh 1080p sắc nét' },
    136: { quality: '720p (HD)', container: 'mp4', hasAudio: false, hasVideo: true, desc: 'Luồng hình ảnh 720p sắc nét' },
    135: { quality: '480p (SD)', container: 'mp4', hasAudio: false, hasVideo: true, desc: 'Luồng hình ảnh 480p' },
    134: { quality: '360p (SD)', container: 'mp4', hasAudio: false, hasVideo: true, desc: 'Luồng hình ảnh 360p nhẹ' },
    140: { quality: '128kbps AAC (M4A)', container: 'm4a', hasAudio: true, hasVideo: false, desc: 'Âm thanh gốc M4A tải thẳng' },
    251: { quality: '160kbps Opus (WebM)', container: 'webm', hasAudio: true, hasVideo: false, desc: 'Âm thanh gốc Opus chất lượng cao' },
    248: { quality: '1080p (WebM)', container: 'webm', hasAudio: false, hasVideo: true, desc: 'Luồng hình ảnh WebM 1080p' },
    247: { quality: '720p (WebM)', container: 'webm', hasAudio: false, hasVideo: true, desc: 'Luồng hình ảnh WebM 720p' }
  };

  /**
   * Inspect and capture videoplayback URLs
   */
  function inspectAndCapture(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return;
    if (!urlStr.includes('/videoplayback')) return;

    try {
      const u = new URL(urlStr, window.location.href);
      const itagStr = u.searchParams.get('itag');
      if (!itagStr) return;
      const itag = parseInt(itagStr, 10);

      // Create clean download URL by removing chunk-specific range/rn
      const downloadUrlObj = new URL(u.toString());
      downloadUrlObj.searchParams.delete('range');
      downloadUrlObj.searchParams.delete('rn');
      const cleanUrl = downloadUrlObj.toString();

      const meta = ITAG_MAP[itag] || {
        quality: u.searchParams.get('qualityLabel') || `${itag}p`,
        container: u.searchParams.get('mime')?.includes('audio') ? 'm4a' : 'mp4',
        hasAudio: Boolean(u.searchParams.get('mime')?.includes('audio')),
        hasVideo: Boolean(u.searchParams.get('mime')?.includes('video')),
        desc: `Stream itag ${itag}`
      };

      const streamObj = {
        itag,
        quality: meta.quality,
        container: meta.container,
        hasAudio: meta.hasAudio,
        hasVideo: meta.hasVideo,
        desc: meta.desc,
        contentLength: u.searchParams.get('clen') || null,
        mimeType: u.searchParams.get('mime') || (meta.hasAudio ? 'audio/mp4' : 'video/mp4'),
        bitrate: u.searchParams.get('bitrate') || null,
        url: cleanUrl,
        timestamp: Date.now()
      };

      captured[itag] = streamObj;

      // Broadcast update to content script
      window.postMessage({
        type: 'YT_EXT_STREAM_CAPTURED',
        stream: streamObj
      }, '*');
    } catch (e) {
      // ignore
    }
  }

  // 1. Hook window.fetch
  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const input = args[0];
    if (typeof input === 'string') {
      inspectAndCapture(input);
    } else if (input && input.url) {
      inspectAndCapture(input.url);
    }
    return originalFetch.apply(this, args);
  };

  // 2. Hook XMLHttpRequest.prototype.open
  const originalXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (typeof url === 'string') {
      inspectAndCapture(url);
    }
    return originalXhrOpen.call(this, method, url, ...rest);
  };

  // 3. Listen for requests from isolated content script
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;

    // Trigger quality switch to force YouTube player to buffer a specific quality
    if (event.data.type === 'YT_EXT_FORCE_QUALITY') {
      const q = event.data.quality;
      try {
        const player = document.getElementById('movie_player');
        if (player && typeof player.setPlaybackQualityRange === 'function') {
          player.setPlaybackQualityRange(q, q);
        }
      } catch (e) {}
      return;
    }

    if (event.data.type !== 'YT_EXT_REQUEST_PLAYER_DATA') return;

    try {
      const player = document.getElementById('movie_player');
      let playerResponse = null;
      let videoData = null;

      if (player && typeof player.getPlayerResponse === 'function') {
        try {
          playerResponse = player.getPlayerResponse();
        } catch (e) {}
      }

      if (!playerResponse && window.ytInitialPlayerResponse) {
        playerResponse = window.ytInitialPlayerResponse;
      }

      if (player && typeof player.getVideoData === 'function') {
        try {
          videoData = player.getVideoData();
        } catch (e) {}
      }

      let captions = [];
      if (playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks) {
        captions = playerResponse.captions.playerCaptionsTracklistRenderer.captionTracks.map((c) => ({
          baseUrl: c.baseUrl,
          name: c.name?.simpleText || c.name?.runs?.[0]?.text || c.languageCode,
          languageCode: c.languageCode,
          kind: c.kind || 'standard',
          isTranslatable: c.isTranslatable || false
        }));
      }

      // Check player formats
      const directFormats = [];
      if (playerResponse?.streamingData) {
        const rawFormats = [
          ...(playerResponse.streamingData.formats || []),
          ...(playerResponse.streamingData.adaptiveFormats || [])
        ];

        rawFormats.forEach((f) => {
          if (f.url) {
            const isAudio = f.mimeType?.startsWith('audio/');
            const itag = f.itag;
            const meta = ITAG_MAP[itag] || {};
            directFormats.push({
              itag,
              quality: f.qualityLabel || meta.quality || (isAudio ? 'Audio' : 'Video'),
              container: isAudio ? (f.mimeType?.includes('webm') ? 'webm' : 'm4a') : 'mp4',
              hasAudio: isAudio || Boolean(f.audioChannels),
              hasVideo: !isAudio,
              mimeType: f.mimeType,
              bitrate: f.bitrate,
              contentLength: f.contentLength,
              url: f.url
            });
          }
        });
      }

      // Combine captured streams with direct formats
      const allStreams = { ...captured };
      directFormats.forEach((f) => {
        if (!allStreams[f.itag]) {
          allStreams[f.itag] = f;
        }
      });

      let availableQualities = [];
      if (player && typeof player.getAvailableQualityLevels === 'function') {
        try {
          availableQualities = player.getAvailableQualityLevels() || [];
        } catch (e) {}
      }

      window.postMessage({
        type: 'YT_EXT_RESPONSE_PLAYER_DATA',
        requestId: event.data.requestId,
        payload: {
          videoId: videoData?.video_id || playerResponse?.videoDetails?.videoId,
          title: videoData?.title || playerResponse?.videoDetails?.title,
          author: videoData?.author || playerResponse?.videoDetails?.author,
          duration: playerResponse?.videoDetails?.lengthSeconds,
          captions,
          streams: Object.values(allStreams),
          availableQualities
        }
      }, '*');
    } catch (err) {
      window.postMessage({
        type: 'YT_EXT_RESPONSE_PLAYER_DATA',
        requestId: event.data.requestId,
        error: err.message
      }, '*');
    }
  });
})();
