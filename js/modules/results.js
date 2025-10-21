// Results module for handling the results panel
const ResultsModule = (function() {
  let resultsContainer;
  let resultsList;
  let closeButton;

  function init() {
    resultsContainer = document.getElementById('results-container');
    resultsList = document.getElementById('results-list');
    closeButton = document.getElementById('close-results');

    if (closeButton) {
      closeButton.addEventListener('click', hidePanel);
    }

    console.log('ResultsModule initialized');
  }

  function showPanel(processedResults) {
    if (!processedResults || !resultsContainer) {
      console.error('No results available or container not found');
      return;
    }
    
    displayResults(processedResults);
    resultsContainer.classList.add('active');
    document.body.classList.add('results-active');
  }

  function hidePanel() {
    if (resultsContainer) {
      resultsContainer.classList.remove('active');
      document.body.classList.remove('results-active');
    }
  }

  function displayResults(processedResults) {
    if (!resultsList) {
      console.error('Results list element not found');
      return;
    }
    
    resultsList.innerHTML = '';
    
    if (!processedResults || !processedResults.results || processedResults.results.length === 0) {
      resultsList.innerHTML = '<div class="no-results">No results found.</div>';
      return;
    }
    
    // Results summary
    const resultsHeader = document.createElement('div');
    resultsHeader.className = 'results-summary';
    resultsHeader.innerHTML = `<strong>${processedResults.totalResults}</strong> results found for <strong>"${UtilsModule.escapeHTML(processedResults.query)}"</strong>`;
    resultsList.appendChild(resultsHeader);
    
    // Result items
    processedResults.results.forEach(result => {
      const resultItem = document.createElement('div');
      resultItem.className = 'result-item';
      
      const urlName = result.urlName;
      const citationUrl = urlName ? UtilsModule.getCitationUrl(urlName) : '#';
      const scorePercent = result.score ? Math.round(result.score * 100) : 0;
      
      let resultHTML = `
        <div class="result-header">
          <div class="result-number">Result #${result.index}</div>
          <div class="result-score">${scorePercent}% match</div>
        </div>
        <div class="result-path">
          <strong>Path:</strong> ${UtilsModule.escapeHTML(result.path)}
          ${urlName ? `<span class="article-link" data-url="${citationUrl}" style="margin-left: 10px; color: #99CCEE; text-decoration: underline; cursor: pointer;">📄 View Article</span>` : ''}
        </div>
        <div class="result-content">
      `;
      
      // Add content
      if (result.parsedContent && result.parsedContent.length > 0) {
        result.parsedContent.forEach((content, idx) => {
          if (content.text && content.text.trim()) {
            resultHTML += `
              <div class="content-item">
                <div class="content-text">${UtilsModule.escapeHTML(content.text.substring(0, 500))}${content.text.length > 500 ? '...' : ''}</div>
              </div>
            `;
          }
        });
      } else if (result.originalText) {
        resultHTML += `
          <div class="content-item">
            <div class="content-text">${UtilsModule.escapeHTML(result.originalText.substring(0, 500))}${result.originalText.length > 500 ? '...' : ''}</div>
          </div>
        `;
      }
      
      resultHTML += '</div>';
      resultItem.innerHTML = resultHTML;
      
      // Add click handler for article link
      if (urlName) {
        const articleLink = resultItem.querySelector('.article-link');
        if (articleLink) {
          articleLink.addEventListener('click', function() {
            const url = this.getAttribute('data-url');
            UtilsModule.navigateToUrl(url);
          });
        }
      }
      
      resultsList.appendChild(resultItem);
    });
  }

  // Public API
  return {
    init: init,
    showPanel: showPanel,
    hidePanel: hidePanel
  };
})();