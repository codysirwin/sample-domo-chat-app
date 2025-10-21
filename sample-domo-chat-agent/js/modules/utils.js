// Utility module for common functions
const UtilsModule = (function() {

  function getCitationUrl(urlName) {
    return `https://domo-support.domo.com/s/article/${urlName}?language=en_US`;
  }

  function escapeHTML(str) {
    if (!str) return '';
    return str
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function navigateToUrl(url) {
    console.log('Navigating to:', url);
    
    if (typeof domo !== 'undefined' && typeof domo.navigate === 'function') {
      try {
        domo.navigate(url, true);
        console.log('domo.navigate() called successfully');
      } catch (error) {
        console.error('Error with domo.navigate():', error);
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  // Public API
  return {
    getCitationUrl: getCitationUrl,
    escapeHTML: escapeHTML,
    navigateToUrl: navigateToUrl
  };
})();