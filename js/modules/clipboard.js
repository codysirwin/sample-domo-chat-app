// Clipboard module for handling copy operations
const ClipboardModule = (function() {

  function init() {
    console.log('ClipboardModule initialized');
  }

  function getClipboardHTML(messageId) {
    return `
      <div class="copy-button-container">
        <button class="clipboard-button" data-message-id="${messageId}">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="m5 15-4-4 4-4"></path>
            <rect x="5" y="5" width="8" height="8" rx="1" ry="1"></rect>
          </svg>
        </button>
        <div class="copy-dropdown">
          <div class="copy-dropdown-item" data-action="copy-response">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="m5 15-4-4 4-4"></path>
              <rect x="5" y="5" width="8" height="8" rx="1" ry="1"></rect>
            </svg>
            Copy Response
          </div>
          <div class="copy-dropdown-item" data-action="copy-with-sources">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="m5 15-4-4 4-4"></path>
              <rect x="5" y="5" width="8" height="8" rx="1" ry="1"></rect>
              <path d="m13 7 3 3-3 3"></path>
            </svg>
            Copy with Sources
          </div>
        </div>
      </div>`;
  }

  function setupClipboard(messageDiv) {
    const clipboardButton = messageDiv.querySelector('.clipboard-button');
    const dropdown = messageDiv.querySelector('.copy-dropdown');
    
    if (!clipboardButton || !dropdown) return;
    
    const messageId = clipboardButton.getAttribute('data-message-id');
    
    // Toggle dropdown on button click
    clipboardButton.addEventListener('click', function(e) {
      e.stopPropagation();
      
      // Close other dropdowns
      document.querySelectorAll('.copy-dropdown.active').forEach(other => {
        if (other !== dropdown) {
          other.classList.remove('active');
        }
      });
      
      dropdown.classList.toggle('active');
    });
    
    // Handle dropdown item clicks
    const dropdownItems = dropdown.querySelectorAll('.copy-dropdown-item');
    dropdownItems.forEach(item => {
      item.addEventListener('click', function(e) {
        e.stopPropagation();
        const action = this.getAttribute('data-action');
        
        const messageData = window.messageStore[messageId];
        if (!messageData) {
          console.error('Message data not found for ID:', messageId);
          copyToClipboard('Error: Could not retrieve message content', 'Copy failed!');
          return;
        }
        
        if (action === 'copy-response') {
          const plainTextContent = convertToPlainText(messageData.content);
          copyToClipboard(plainTextContent, 'Response copied to clipboard!');
        } else if (action === 'copy-with-sources') {
          const formattedContent = formatResponseWithSources(messageData.content, messageData.citations);
          copyToClipboard(formattedContent, 'Response with sources copied to clipboard!');
        }
        
        dropdown.classList.remove('active');
      });
    });
  }

  function convertToPlainText(content) {
    if (!content) return '';
    
    let plainText = content;
    plainText = plainText.replace(/<strong>(.*?)<\/strong>/g, '$1');
    plainText = plainText.replace(/<span class="numbered-item">/g, '');
    plainText = plainText.replace(/<span class="bullet-item">/g, '');
    plainText = plainText.replace(/<\/span>/g, '');
    plainText = plainText.replace(/<br><br>/g, '\n\n');
    plainText = plainText.replace(/<br>/g, '\n');
    plainText = plainText.replace(/<[^>]*>/g, '');
    plainText = plainText.replace(/\*\*(.*?)\*\*/g, '$1');
    plainText = plainText.replace(/\n\s*\n\s*\n/g, '\n\n');
    
    return plainText.trim();
  }

  function formatResponseWithSources(content, citations) {
    let formatted = convertToPlainText(content);
    
    if (citations && citations.length > 0) {
      formatted += '\n\n--- Sources ---\n';
      citations.forEach((citation, index) => {
        if (citation.urlName) {
          const url = UtilsModule.getCitationUrl(citation.urlName);
          const title = citation.title || `Article ${citation.urlName}`;
          formatted += `• ${title}: ${url}\n`;
        }
      });
    }
    
    return formatted;
  }

  async function copyToClipboard(text, successMessage) {
    try {
      const inIframe = window.self !== window.top;
      
      if (!inIframe && navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          showCopyFeedback(successMessage);
          return;
        } catch (error) {
          console.log('Modern clipboard failed, falling back:', error);
        }
      }
      
      // Fallback method
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      
      try {
        const successful = document.execCommand('copy');
        if (successful) {
          showCopyFeedback(successMessage);
        } else {
          showCopyFeedback('Copy failed. Please copy manually.');
        }
      } catch (err) {
        console.error('Fallback copy failed:', err);
        showCopyFeedback('Copy failed. Please copy manually.');
      } finally {
        document.body.removeChild(textArea);
      }
    } catch (error) {
      console.error('Copy to clipboard failed:', error);
      showCopyFeedback('Copy failed. Please copy manually.');
    }
  }

  function showCopyFeedback(message) {
    const feedback = document.createElement('div');
    feedback.textContent = message;
    feedback.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background-color: #99CCEE;
      color: white;
      padding: 12px 20px;
      border-radius: 6px;
      font-weight: 500;
      z-index: 10000;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      transition: all 0.3s ease;
    `;
    
    document.body.appendChild(feedback);
    
    setTimeout(() => {
      feedback.style.transform = 'translateX(0)';
    }, 10);
    
    setTimeout(() => {
      feedback.style.opacity = '0';
      feedback.style.transform = 'translateX(100%)';
      setTimeout(() => {
        if (feedback.parentNode) {
          document.body.removeChild(feedback);
        }
      }, 300);
    }, 3000);
  }

  // Public API
  return {
    init: init,
    getClipboardHTML: getClipboardHTML,
    setupClipboard: setupClipboard
  };
})();