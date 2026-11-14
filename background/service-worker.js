/**
 * YouTube Downloader Pro - Background Service Worker
 * Manifest V3 Compliant (Zero Intermediaries & Zero Login Required)
 */

const MAX_HISTORY = 50;

/**
 * Save record to download history
 */
async function appendHistory(record) {
  try {
    const { downloadHistory = [] } = await chrome.storage.local.get('downloadHistory');
    const newRecord = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      title: record.title || 'YouTube Video',
      type: record.type || 'video',
      quality: record.quality || '',
      filename: record.filename || '',
      url: record.url || '',
      videoId: record.videoId || '',
      status: 'completed'
    };

    const updated = [newRecord, ...downloadHistory.slice(0, MAX_HISTORY - 1)];
    await chrome.storage.local.set({ downloadHistory: updated });
    return newRecord;
  } catch (err) {
    console.warn('Error saving download history:', err);
    return null;
  }
}

/**
 * Clean filename suggestions for downloads from YouTube tab
 */
if (chrome.downloads && chrome.downloads.onDeterminingFilename) {
  chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
    if (typeof item.url === 'string' && item.url.startsWith('blob:https://www.youtube.com/')) {
      const cleanName = (item.filename || 'video.mp4')
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      suggest({ filename: cleanName, conflictAction: 'uniquify' });
    }
  });
}

/**
 * Handle incoming runtime messages
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      const { action } = message;

      // 1. Record completed in-page download
      if (action === 'RECORD_HISTORY') {
        await appendHistory(message.record || {});
        sendResponse({ success: true });
        return;
      }

      // 2. Direct File Download (Thumbnails, etc.)
      if (action === 'START_DOWNLOAD') {
        const { url, filename, title, videoId, quality, type } = message;
        if (!url) {
          sendResponse({ success: false, error: 'Thiếu đường dẫn tải về (URL).' });
          return;
        }

        try {
          const downloadId = await chrome.downloads.download({
            url,
            filename: filename || 'download',
            conflictAction: 'uniquify',
            saveAs: false
          });

          await appendHistory({
            title,
            filename,
            videoId,
            quality,
            type,
            url
          });

          sendResponse({ success: true, downloadId });
        } catch (downloadErr) {
          console.warn('Download error:', downloadErr.message);
          sendResponse({ success: false, error: `Lỗi tải file: ${downloadErr.message}` });
        }
        return;
      }

      // 3. Download history
      if (action === 'GET_DOWNLOAD_HISTORY') {
        const { downloadHistory = [] } = await chrome.storage.local.get('downloadHistory');
        sendResponse({ success: true, history: downloadHistory });
        return;
      }

      // 4. Clear download history
      if (action === 'CLEAR_DOWNLOAD_HISTORY') {
        await chrome.storage.local.set({ downloadHistory: [] });
        sendResponse({ success: true });
        return;
      }

      sendResponse({ success: false, error: 'Hành động không xác định.' });
    } catch (error) {
      console.warn('Runtime message error:', error.message);
      sendResponse({ success: false, error: error.message });
    }
  })();

  return true;
});

/**
 * Badge notification on download complete
 */
chrome.downloads.onChanged.addListener(async (delta) => {
  if (delta.state && delta.state.current === 'complete') {
    try {
      await chrome.action.setBadgeText({ text: '✓' });
      await chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });
      setTimeout(async () => {
        await chrome.action.setBadgeText({ text: '' });
      }, 4000);
    } catch (e) {
      // ignore
    }
  }
});
