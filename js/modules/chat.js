// Chat module for handling chat UI and message display
const ChatModule = (function() {
  let chatInput;
  let sendButton;
  let loadingIndicator;
  let chatMessages;
  let suggestionQuestions;
  let suggestionsContainer;
  let chatHistory = [];
  let currentProcessedResults = null;

  function init() {
    // Get DOM elements
    chatInput = document.getElementById('chat-input');
    sendButton = document.getElementById('send-button');
    loadingIndicator = document.getElementById('loading-indicator');
    chatMessages = document.getElementById('chat-messages');
    suggestionQuestions = document.querySelectorAll('.suggestion-question');
    suggestionsContainer = document.getElementById('suggestions-container');

    // Initialize chat history with welcome message
    chatHistory.push({
      role: "bot",
      content: "Hi! I'm your Domo Support Assistant. I can help you with questions about connectors, data integration, dashboards, and more. Feel free to ask follow-up questions - I'll remember our conversation!"
    });

    // Set up event listeners
    setupEventListeners();

    console.log('ChatModule initialized');
  }

  function setupEventListeners() {
    // Send button and Enter key
    sendButton.addEventListener('click', handleUserMessage);
    chatInput.addEventListener('keypress', function (e) {
      if (e.key === 'Enter') {
        handleUserMessage();
      }
    });

    // Hide suggestions when user starts typing
    chatInput.addEventListener('input', function() {
      if (this.value.trim().length > 0 && suggestionsContainer) {
        hideSuggestions();
      }
    });

    // Suggestion questions
    suggestionQuestions.forEach(question => {
      question.addEventListener('click', function() {
        chatInput.value = this.textContent;
        hideSuggestions();
        handleUserMessage();
      });
    });

    // Global click handler for copy dropdowns and view results
    document.body.addEventListener('click', function(e) {
      handleGlobalClicks(e);
    });
  }

  function handleGlobalClicks(e) {
    let target = e.target;
    
    // Close all copy dropdowns when clicking outside
    if (!target.closest('.copy-button-container')) {
      document.querySelectorAll('.copy-dropdown.active').forEach(dropdown => {
        dropdown.classList.remove('active');
      });
    }
    
    // Check for view results button
    while (target != null && target !== document) {
      if (target.classList && target.classList.contains('view-results-button')) {
        console.log("View Results button clicked!");
        if (typeof ResultsModule !== 'undefined') {
          ResultsModule.showPanel(currentProcessedResults);
        }
        return;
      }
      target = target.parentElement;
    }
  }

  async function handleUserMessage() {
    const userMessage = chatInput.value.trim();
    if (!userMessage) return;

    // Hide suggestions and clear input
    hideSuggestions();
    addMessageToChat('user', userMessage);
    chatInput.value = '';

    // Store in chat history
    chatHistory.push({ role: "user", content: userMessage });

    try {
      // Show loading indicator
      loadingIndicator.classList.remove('hidden');

      // Step 1: Analyze query with smaller model
      console.log('Analyzing query...');
      const analysis = await QueryAnalyzer.analyzeQuery(userMessage);
      console.log('Query analysis:', analysis);

      // Step 2: Generate multiple search queries
      console.log('Generating search queries...');
      const searchQueries = await QueryAnalyzer.generateSearchQueries(userMessage, analysis);
      console.log('Generated search queries:', searchQueries);

      // Step 3: Execute multi-search
      console.log('Executing multi-search...');
      const searchResults = await APIModule.multiSearch(searchQueries, analysis);
      console.log('Multi-search results:', searchResults);

      // Step 4: Get neighboring chunks and download content
      const enrichedResults = await APIModule.getNeighboringChunks(searchResults);
      const resultsWithFullContent = await APIModule.downloadFullContent(enrichedResults);
      
      // Step 5: Process results 
      const processedResults = await ParserModule.generateText(resultsWithFullContent, userMessage);
      currentProcessedResults = processedResults;

      // Step 6: Generate AI response with analysis context
      const aiResponse = await APIModule.generateBotResponse(processedResults, userMessage, chatHistory, analysis);

      // Add to chat with citations
      addMessageToChat('bot', aiResponse.message, aiResponse.citations, true);

      // Store in history
      chatHistory.push({
        role: "bot",
        content: aiResponse.message,
        citations: aiResponse.citations,
        analysis: aiResponse.searchAnalysis
      });

    } catch (error) {
      console.error('Error processing message:', error);
      addMessageToChat('bot', "I'm sorry, I encountered an error while processing your question. Please try again.");
    } finally {
      loadingIndicator.classList.add('hidden');
      scrollToBottom();
    }
  }

  function addMessageToChat(role, content, citations = [], showViewResults = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = role === 'user' ? 'user-message' : 'bot-message';

    const formattedContent = role === 'bot' ? formatBotResponse(content) : content;
    
    let messageHTML = `<div class="message-content">${formattedContent}`;
    
    // Add clipboard for bot messages
    if (role === 'bot') {
      const messageId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
      messageHTML += ClipboardModule.getClipboardHTML(messageId);
      
      // Store content for clipboard
      if (!window.messageStore) window.messageStore = {};
      window.messageStore[messageId] = { content: content, citations: citations };
    }
    
    // Add citations
    if (role === 'bot' && citations && citations.length > 0) {
      messageHTML += getCitationsHTML(citations);
    }
    
    // Add view results button
    if (role === 'bot' && showViewResults && currentProcessedResults) {
      messageHTML += `
        <div class="view-results-container">
          <button class="view-results-button">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
            View Search Results
          </button>
        </div>`;
    }
    
    messageHTML += `</div>`;
    messageDiv.innerHTML = messageHTML;
    
    // Set up citations and clipboard functionality
    if (role === 'bot') {
      setupCitationLinks(messageDiv, citations);
      ClipboardModule.setupClipboard(messageDiv);
    }
    
    chatMessages.appendChild(messageDiv);
    scrollToBottom();
  }

  function getCitationsHTML(citations) {
    let html = `
      <div class="citations-container collapsed">
        <div class="citations-toggle" data-action="toggle-sources">
          <span class="citations-header">Sources (${citations.length})</span>
          <svg class="toggle-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
        </div>
        <div class="citations-content">`;
    
    citations.forEach((citation, index) => {
      if (citation.urlName) {
        const citationUrl = UtilsModule.getCitationUrl(citation.urlName);
        const displayTitle = citation.title || `Article ${citation.urlName}`;
        
        html += `
          <div class="citation-item">
            <span class="citation-link" data-url="${citationUrl}" data-citation-index="${index}">
              ${UtilsModule.escapeHTML(displayTitle)}
            </span>
          </div>`;
      }
    });
    
    html += `</div></div>`;
    return html;
  }

  function setupCitationLinks(messageDiv, citations) {
    const citationLinks = messageDiv.querySelectorAll('.citation-link');
    citationLinks.forEach((link, index) => {
      link.addEventListener('click', function() {
        const url = this.getAttribute('data-url');
        UtilsModule.navigateToUrl(url);
      });
    });

    // Citation toggle functionality
    const citationsToggle = messageDiv.querySelector('.citations-toggle');
    const citationsContainer = messageDiv.querySelector('.citations-container');
    
    if (citationsToggle && citationsContainer) {
      citationsToggle.addEventListener('click', function() {
        citationsContainer.classList.toggle('collapsed');
        citationsContainer.classList.toggle('expanded');
      });
    }
  }

  function formatBotResponse(text) {
    if (!text) return '';
    
    let formatted = text;
    
    // Convert markdown headers to HTML
    formatted = formatted.replace(/^### (.*$)/gm, '<h3>$1</h3>');
    formatted = formatted.replace(/^## (.*$)/gm, '<h2>$1</h2>');
    formatted = formatted.replace(/^# (.*$)/gm, '<h1>$1</h1>');
    
    // Convert **bold** to <strong>
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Convert numbered lists and bullet points
    formatted = formatted.replace(/(\d+\.\s+[^\n]*)/g, '<span class="numbered-item">$1</span>');
    formatted = formatted.replace(/^-\s+([^\n]*)/gm, '<span class="bullet-item">• $1</span>');
    
    // Convert line breaks
    formatted = formatted.replace(/\n\n/g, '<br><br>');
    formatted = formatted.replace(/\n/g, '<br>');
    
    return formatted;
  }

  function hideSuggestions() {
    if (suggestionsContainer && !suggestionsContainer.classList.contains('hidden')) {
      suggestionsContainer.classList.add('hidden');
      setTimeout(() => {
        if (suggestionsContainer.parentNode) {
          suggestionsContainer.parentNode.removeChild(suggestionsContainer);
        }
      }, 300);
    }
  }

  function scrollToBottom() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  // Public API
  return {
    init: init,
    getChatHistory: () => chatHistory,
    setCurrentResults: (results) => { currentProcessedResults = results; }
  };
})();