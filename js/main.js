// Main application entry point
document.addEventListener('DOMContentLoaded', function () {
  // Debug: Check if domo.navigate is available
  console.log('=== Domo Navigation Debug ===');
  console.log('domo object:', typeof domo !== 'undefined' ? domo : 'undefined');
  console.log('domo.navigate function:', typeof domo !== 'undefined' && typeof domo.navigate === 'function' ? 'available' : 'not available');
  
  // Test function for debugging navigation (can be called from console)
  window.testDomoNavigate = function(url) {
    console.log('Testing domo.navigate with URL:', url);
    if (typeof domo !== 'undefined' && typeof domo.navigate === 'function') {
      console.log('Calling domo.navigate()...');
      try {
        domo.navigate(url || 'https://domo-support.domo.com/s/article/360043428773?language=en_US', true);
        console.log('domo.navigate() completed');
      } catch (error) {
        console.error('domo.navigate() failed:', error);
      }
    } else {
      console.log('domo.navigate not available');
    }
  };

  // Initialize all modules
  try {
    // Initialize chat module
    if (typeof ChatModule !== 'undefined') {
      ChatModule.init();
    }

    // Initialize results panel
    if (typeof ResultsModule !== 'undefined') {
      ResultsModule.init();
    }

    // Initialize clipboard module
    if (typeof ClipboardModule !== 'undefined') {
      ClipboardModule.init();
    }

    console.log('Application initialized successfully');
  } catch (error) {
    console.error('Error initializing application:', error);
  }
});