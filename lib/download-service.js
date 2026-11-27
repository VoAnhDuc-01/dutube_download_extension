/**
 * YouTube Downloader Pro - Download Service
 * Direct Stream Resolver & Format Builder (Zero Redirects • Zero Login)
 */

const DownloadService = {
  /**
   * Fetch stream information with multiple direct sources
   * @param {string} videoId 
   * @param {Array} sniffedStreams - Media streams captured by webRequest or main-world sniffer
   */
  async getStreamInfo(videoId, sniffedStreams = []) {
    if (!videoId) throw new Error('Video ID is required');

    // 1. Get clean metadata via oEmbed (100% reliable, zero login)
    let meta = {
      videoId,
      title: 'YouTube Video',
      author: 'YouTube Creator',
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      maxThumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      durationStr: '00:00'
    };

    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
      const oRes = await fetch(oembedUrl);
      if (oRes.ok) {
        const oData = await oRes.json();
        meta.title = oData.title || meta.title;
        meta.author = oData.author_name || meta.author;
        if (oData.thumbnail_url) meta.thumbnail = oData.thumbnail_url;
      }
    } catch (e) {
      // ignore
    }

    // 2. Check if we already have captured streams from the active tab
    if (sniffedStreams && sniffedStreams.length > 0) {
      const combinedStreams = sniffedStreams
        .filter((s) => s.hasAudio && s.hasVideo && Boolean(s.url))
        .map((s) => ({
          itag: s.itag,
          quality: s.quality || '360p',
          container: s.container || 'mp4',
          mimeType: s.mimeType || 'video/mp4',
          contentLength: s.contentLength,
          url: s.url
        }));

      const audioStreams = sniffedStreams
        .filter((s) => s.hasAudio && !s.hasVideo && Boolean(s.url))
        .map((s) => ({
          itag: s.itag,
          quality: s.quality || (s.container === 'm4a' ? '128kbps AAC (M4A)' : '160kbps Opus'),
          formatName: s.container === 'm4a' ? 'M4A' : 'WebM',
          container: s.container || 'm4a',
          mimeType: s.mimeType || 'audio/mp4',
          contentLength: s.contentLength,
          url: s.url
        }));

      const videoStreams = sniffedStreams
        .filter((s) => s.hasVideo && !s.hasAudio && Boolean(s.url))
        .map((s) => ({
          itag: s.itag,
          quality: s.quality || 'Video',
          resolution: s.quality || '720p',
          container: s.container || 'mp4',
          mimeType: s.mimeType || 'video/mp4',
          contentLength: s.contentLength,
          url: s.url
        }));

      if (combinedStreams.length > 0 || audioStreams.length > 0 || videoStreams.length > 0) {
        return {
          isDirect: true,
          source: 'sniffer',
          ...meta,
          combinedStreams,
          audioStreams,
          videoStreams
        };
      }
    }

    // 3. Try fetching direct stream via InnerTube ANDROID_VR
    try {
      const body = {
        videoId,
        context: {
          client: {
            clientName: 'ANDROID_VR',
            clientVersion: '1.60.19',
            hl: 'vi',
            gl: 'VN'
          }
        }
      };

      const res = await fetch('https://www.youtube.com/youtubei/v1/player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (res.ok) {
        const data = await res.json();
        const status = data.playabilityStatus?.status;

        if (status === 'OK' && data.streamingData) {
          const videoDetails = data.videoDetails || {};
          meta.title = videoDetails.title || meta.title;
          meta.author = videoDetails.author || meta.author;
          meta.durationStr = YTHelpers.formatDuration(videoDetails.lengthSeconds || 0);

          const formats = data.streamingData.formats || [];
          const adaptiveFormats = data.streamingData.adaptiveFormats || [];

          const combinedStreams = formats
            .filter((f) => Boolean(f.url))
            .map((f) => ({
              itag: f.itag,
              quality: f.qualityLabel || f.quality || '360p',
              container: 'mp4',
              mimeType: f.mimeType || 'video/mp4',
              hasAudio: true,
              hasVideo: true,
              contentLength: f.contentLength,
              url: f.url
            }));

          const audioStreams = adaptiveFormats
            .filter((f) => f.mimeType && f.mimeType.startsWith('audio/') && Boolean(f.url))
            .map((f) => {
              const isM4a = f.mimeType.includes('audio/mp4') || f.container === 'm4a';
              return {
                itag: f.itag,
                quality: isM4a ? '128kbps AAC (M4A)' : '160kbps Opus (WebM)',
                formatName: isM4a ? 'M4A' : 'WebM',
                container: isM4a ? 'm4a' : 'webm',
                mimeType: f.mimeType,
                contentLength: f.contentLength,
                url: f.url
              };
            });

          const videoStreams = adaptiveFormats
            .filter((f) => f.mimeType && f.mimeType.startsWith('video/mp4') && Boolean(f.url))
            .map((f) => ({
              itag: f.itag,
              quality: f.qualityLabel || 'Video',
              resolution: f.qualityLabel,
              container: 'mp4',
              mimeType: f.mimeType,
              contentLength: f.contentLength,
              url: f.url
            }));

          if (combinedStreams.length > 0 || audioStreams.length > 0) {
            return {
              isDirect: true,
              source: 'innertube',
              ...meta,
              combinedStreams,
              audioStreams,
              videoStreams
            };
          }
        }
      }
    } catch (err) {
      console.warn('InnerTube fetch warning:', err);
    }

    // 4. Default formats ready for in-page instant capture & download
    return {
      isDirect: false,
      needPlayerCapture: true,
      ...meta,
      combinedStreams: [
        { itag: 18, quality: '360p', container: 'mp4', hasAudio: true, hasVideo: true }
      ],
      audioStreams: [
        { itag: 140, quality: '128kbps AAC (M4A)', formatName: 'M4A', container: 'm4a' },
        { itag: 251, quality: '160kbps Opus (WebM)', formatName: 'WebM', container: 'webm' }
      ],
      videoStreams: [
        { itag: 137, quality: '1080p', resolution: '1080p', container: 'mp4' },
        { itag: 136, quality: '720p', resolution: '720p', container: 'mp4' }
      ]
    };
  }
};

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DownloadService;
}
if (typeof globalThis !== 'undefined') {
  globalThis.DownloadService = DownloadService;
}
