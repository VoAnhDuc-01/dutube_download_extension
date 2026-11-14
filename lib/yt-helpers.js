/**
 * YouTube Downloader Pro - Helper Utilities
 */

const YTHelpers = {
  /**
   * Extract YouTube Video ID from any URL format
   * Supports: watch?v=, youtu.be, shorts, embed, music.youtube.com
   */
  extractVideoId(url) {
    if (!url) return null;
    const cleanUrl = url.trim();

    // Standard watch URL: youtube.com/watch?v=ID
    const watchMatch = cleanUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (watchMatch) return watchMatch[1];

    // Shortened URL: youtu.be/ID
    const beMatch = cleanUrl.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
    if (beMatch) return beMatch[1];

    // Shorts URL: youtube.com/shorts/ID
    const shortsMatch = cleanUrl.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
    if (shortsMatch) return shortsMatch[1];

    // Embed URL: youtube.com/embed/ID
    const embedMatch = cleanUrl.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
    if (embedMatch) return embedMatch[1];

    // Live URL: youtube.com/live/ID
    const liveMatch = cleanUrl.match(/\/live\/([a-zA-Z0-9_-]{11})/);
    if (liveMatch) return liveMatch[1];

    // Direct 11-char ID
    if (/^[a-zA-Z0-9_-]{11}$/.test(cleanUrl)) {
      return cleanUrl;
    }

    return null;
  },

  /**
   * Sanitize string for valid filesystem filename (cross-platform, Windows-safe)
   */
  sanitizeFilename(name) {
    if (!name) return 'youtube_video';
    return name
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/[\x00-\x1f\x7f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 150); // limit filename length
  },

  /**
   * Format seconds to HH:MM:SS or MM:SS
   */
  formatDuration(seconds) {
    const sec = parseInt(seconds, 10);
    if (isNaN(sec) || sec <= 0) return '00:00';

    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;

    const pad = (n) => String(n).padStart(2, '0');
    if (h > 0) {
      return `${h}:${pad(m)}:${pad(s)}`;
    }
    return `${pad(m)}:${pad(s)}`;
  },

  /**
   * Format bytes to readable string (e.g. 15.4 MB)
   */
  formatBytes(bytes) {
    if (!bytes || isNaN(bytes)) return '';
    const b = parseInt(bytes, 10);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  },

  /**
   * Convert milliseconds to SRT timestamp: 00:01:23,456
   */
  msToSrtTime(ms) {
    const totalMs = Math.max(0, parseInt(ms, 10) || 0);
    const hours = Math.floor(totalMs / 3600000);
    const minutes = Math.floor((totalMs % 3600000) / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const remainderMs = totalMs % 1000;

    const pad = (n, len = 2) => String(n).padStart(len, '0');
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(remainderMs, 3)}`;
  },

  /**
   * Convert seconds (float) to SRT timestamp: 00:01:23,456
   */
  secToSrtTime(seconds) {
    return this.msToSrtTime(Math.round(parseFloat(seconds) * 1000));
  },

  /**
   * Parse YouTube json3 captions events to standard SRT text
   */
  json3ToSrt(json3Data) {
    if (!json3Data || !Array.isArray(json3Data.events)) return '';

    let srt = '';
    let counter = 1;

    for (const ev of json3Data.events) {
      if (!ev.segs || !ev.segs.length) continue;

      const text = ev.segs
        .map((s) => s.utf8 || '')
        .join('')
        .replace(/\n/g, ' ')
        .trim();

      if (!text) continue;

      const startMs = ev.tStartMs || 0;
      const durationMs = ev.dDurationMs || 2000;
      const endMs = startMs + durationMs;

      srt += `${counter}\n`;
      srt += `${this.msToSrtTime(startMs)} --> ${this.msToSrtTime(endMs)}\n`;
      srt += `${text}\n\n`;
      counter++;
    }

    return srt;
  },

  /**
   * Parse YouTube XML captions (<transcript><text start="1.2" dur="3.4">Hello</text></transcript>) to SRT
   */
  xmlToSrt(xmlText) {
    if (!xmlText) return '';

    let srt = '';
    let counter = 1;

    // Simple regex parser for <text start="..." dur="...">content</text>
    const regex = /<text\s+start="([0-9.]+)"\s+dur="([0-9.]+)"[^>]*>([\s\S]*?)<\/text>/gi;
    let match;

    while ((match = regex.exec(xmlText)) !== null) {
      const startSec = parseFloat(match[1]);
      const durSec = parseFloat(match[2]);
      const endSec = startSec + durSec;
      
      // Decode HTML entities
      const text = match[3]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\n/g, ' ')
        .trim();

      if (!text) continue;

      srt += `${counter}\n`;
      srt += `${this.secToSrtTime(startSec)} --> ${this.secToSrtTime(endSec)}\n`;
      srt += `${text}\n\n`;
      counter++;
    }

    return srt;
  },

  /**
   * Generate Thumbnail URLs for a video ID
   */
  getThumbnailUrls(videoId) {
    if (!videoId) return [];
    return [
      {
        quality: 'MaxRes (1080p)',
        name: 'maxresdefault.jpg',
        url: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
        resolution: '1920x1080'
      },
      {
        quality: 'High (720p)',
        name: 'hqdefault.jpg',
        url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        resolution: '480x360'
      },
      {
        quality: 'Medium (480p)',
        name: 'mqdefault.jpg',
        url: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        resolution: '320x180'
      },
      {
        quality: 'Standard (360p)',
        name: 'sddefault.jpg',
        url: `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
        resolution: '640x480'
      }
    ];
  }
};

// Export for module/worker or window
if (typeof module !== 'undefined' && module.exports) {
  module.exports = YTHelpers;
}
if (typeof globalThis !== 'undefined') {
  globalThis.YTHelpers = YTHelpers;
}
