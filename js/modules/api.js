// API module for handling all API calls and data fetching
const APIModule = (function() {
  

  //Bring in your fileset id as part of this
  async function queryFilesets(query) {
    const endpoint = '/domo/files/v1/filesets/{fileset_id}/query';
    const payload = {
      query: query,
      directoryPath: "",
      topK: 6
    };

    try {
      const response = await domo.post(endpoint, payload);
      console.log('Filesets API response:', response);
      return response;
    } catch (error) {
      console.error('Error querying filesets API:', error);
      throw error;
    }
  }

  async function multiSearch(searchQueries, analysis) {
    console.log('Executing multi-search with queries:', searchQueries);
    
    const searchPromises = searchQueries.map(async (query, index) => {
      try {
        const result = await queryFilesets(query);
        return {
          query: query,
          results: result,
          queryIndex: index
        };
      } catch (error) {
        console.error(`Error in search ${index}:`, error);
        return {
          query: query,
          results: { matches: [] },
          queryIndex: index,
          error: error
        };
      }
    });

    const searchResults = await Promise.all(searchPromises);
    
    // Combine and deduplicate results
    const combinedResults = combineSearchResults(searchResults, analysis);
    
    return combinedResults;
  }

  function combineSearchResults(searchResults, analysis) {
    const seenFileIds = new Set();
    const combinedMatches = [];
    
    searchResults.forEach((searchResult, searchIndex) => {
      if (searchResult.results && searchResult.results.matches) {
        searchResult.results.matches.forEach(match => {
          const fileId = match.metadata?.fileId;
          
          if (fileId && !seenFileIds.has(fileId)) {
            seenFileIds.add(fileId);
            
            // Add search context and boost score based on query priority
            const enhancedMatch = {
              ...match,
              searchQuery: searchResult.query,
              searchIndex: searchIndex,
              boostedScore: calculateBoostedScore(match.score, searchIndex, analysis)
            };
            
            combinedMatches.push(enhancedMatch);
          }
        });
      }
    });
    
    // Sort by boosted score and recency
    combinedMatches.sort((a, b) => {
      // First sort by boosted score
      const scoreDiff = b.boostedScore - a.boostedScore;
      if (Math.abs(scoreDiff) > 0.1) return scoreDiff;
      
      // Then by creation date if available
      const dateA = a.metadata?.createdAt ? new Date(a.metadata.createdAt) : new Date(0);
      const dateB = b.metadata?.createdAt ? new Date(b.metadata.createdAt) : new Date(0);
      return dateB - dateA;
    });
    
    // Return top 8 results
    return {
      matches: combinedMatches.slice(0, 8),
      totalSearches: searchResults.length,
      totalUniqueResults: combinedMatches.length
    };
  }

  function calculateBoostedScore(originalScore, searchIndex, analysis) {
    let boostedScore = originalScore;
    
    // Boost primary query results
    if (searchIndex === 0) {
      boostedScore *= 1.2;
    }
    
    // Boost based on priority
    if (analysis.priority === 'high') {
      boostedScore *= 1.1;
    }
    
    // Boost based on intent
    if (analysis.intent === 'troubleshooting') {
      boostedScore *= 1.15; // Troubleshooting articles are often more valuable
    }
    
    return Math.min(boostedScore, 1.0); // Cap at 1.0
  }

  async function getNeighboringChunks(searchResults) {
    console.log('Getting neighboring chunks for', searchResults);
    return {
      ...searchResults,
      neighboringChunks: []
    };
  }

  async function downloadFullContent(enrichedResults) {
    console.log('Downloading full file content for results');

    const matches = enrichedResults.matches || [];
    
    // Sort matches by boosted score and creation date
    matches.sort((a, b) => {
      const scoreDiff = (b.boostedScore || b.score) - (a.boostedScore || a.score);
      if (Math.abs(scoreDiff) > 0.1) return scoreDiff;
      
      const dateA = a.metadata?.createdAt ? new Date(a.metadata.createdAt) : new Date(0);
      const dateB = b.metadata?.createdAt ? new Date(b.metadata.createdAt) : new Date(0);
      return dateB - dateA;
    });

    const resultsWithFullContent = { ...enrichedResults };

    const downloadPromises = matches.map(async (match, index) => {
      if (match.metadata && match.metadata.fileId) {
        try {
          const fileId = match.metadata.fileId;
          console.log(`Attempting to download file ID: ${fileId}`);

          const endpoint = `c1895698-5f13-4c06-9b73-6baa475d1791/files/${fileId}/download`;
          
          try {
            // Handle potential redirect by using fetch with redirect: 'follow'
            const response = await fetch(endpoint, {
              method: 'GET',
              headers: {
                'Authorization': `Bearer ${domo.env.authToken}`,
                'Content-Type': 'application/json'
              },
              redirect: 'follow'
            });

            if (response.ok) {
              const fullContent = await response.text();
              console.log(`Downloaded full content for file ID: ${fileId}`);
              console.log(`Content preview: ${fullContent.substring(0, 100)}...`);

              matches[index] = {
                ...match,
                fullContent: fullContent
              };
            } else {
              console.error(`Download failed for file ID ${fileId}:`, response.status);
              // Fallback to domo.get
              try {
                const fullContent = await domo.get(endpoint);
                matches[index] = {
                  ...match,
                  fullContent: fullContent
                };
              } catch (fallbackError) {
                console.error(`Fallback download failed for file ID ${fileId}:`, fallbackError);
              }
            }
          } catch (downloadError) {
            console.error(`Error downloading file ID ${fileId}:`, downloadError);
            console.log('Continuing with snippet-only content for this match');
          }
        } catch (error) {
          console.error(`Error processing file ID ${match.metadata.fileId}:`, error);
        }
      } else {
        console.warn('No fileId found for match:', match);
      }
    });

    await Promise.all(downloadPromises);
    resultsWithFullContent.matches = matches;
    return resultsWithFullContent;
  }

  async function generateBotResponse(processedResults, query, chatHistory, analysis) {
    console.log('Generating bot response for:', query);

    const contextTexts = [];
    const citationMap = new Map();

    processedResults.results.forEach(result => {
      if (result.urlName && !citationMap.has(result.urlName)) {
        const citation = {
          urlName: result.urlName,
          title: result.articleTitle || `Article ${result.urlName}`,
          score: result.score || 0,
          recency: result.createdAt || null
        };
        citationMap.set(result.urlName, citation);
      }

      let resultContext = `-- Article: ${result.path} --\n`;
      if (result.searchQuery) {
        resultContext += `-- Found via search: "${result.searchQuery}" --\n`;
      }
      if (result.createdAt) {
        resultContext += `-- Created: ${result.createdAt} --\n`;
      }
      
      // Use full content if available, otherwise use parsed content
      if (result.fullContent && typeof result.fullContent === 'string') {
        console.log('Using full content for context generation');
        resultContext += `Full Content: ${result.fullContent}\n`;
      } else if (result.parsedContent && result.parsedContent.length > 0) {
        console.log('Using parsed content for context generation');
        result.parsedContent.forEach(content => {
          if (content.text && content.text.trim()) {
            resultContext += `Content: ${content.text}\n`;
          }
        });
      }
      
      contextTexts.push(resultContext);
    });

    const sortedCitations = Array.from(citationMap.values())
      .sort((a, b) => {
        // Sort by score first, then by recency
        const scoreDiff = b.score - a.score;
        if (Math.abs(scoreDiff) > 0.1) return scoreDiff;
        
        const dateA = a.recency ? new Date(a.recency) : new Date(0);
        const dateB = b.recency ? new Date(b.recency) : new Date(0);
        return dateB - dateA;
      });

    const conversationHistory = chatHistory.slice(-6);
    const conversationContext = conversationHistory.map(msg => {
      if (msg.role === 'user') {
        return `User: ${msg.content}`;
      } else {
        return `Assistant: ${msg.content}`;
      }
    }).join('\n');

    //Establish system prompt - adjust to meet your specific needs

    const formattedInput = `
      QUERY ANALYSIS:
      - Intent: ${analysis.intent}
      - User Level: ${analysis.userLevel}
      - Question Type: ${analysis.questionType}
      - Key Entities: ${analysis.entities.join(', ')}
      
      CONVERSATION HISTORY:
      ${conversationContext}
      
      CURRENT USER QUESTION: ${query}
      
      RELEVANT DOCUMENTATION CONTEXT:
      ${contextTexts.join('\n\n')}
      
      ROLE & EXPERTISE:
      You are the ... Respond as a trusted advisor and strategic partner, not a support agent. Demonstrate authoritative knowledge of economics.
      
      RESPONSE STRATEGY:
      - Lead with strategic business value and outcomes, not just features
      - Use consultative language that demonstrates expertise and builds confidence
      - Prioritize information from more recent articles when available
      - Make definitive statements about capabilities (avoid "can," "may," "might")
      - Reference specific research 
      - Emphasize unique platform capabilities over generic functionality
      
      RESPONSE ADAPTATION:
      - User Level: ${analysis.userLevel} - Adjust technical depth accordingly
      - Intent: ${analysis.intent} - Focus on solving their specific business challenge
      - Use precise economic terminology
      - Frame capabilities as proven enterprise solutions
      
      STRUCTURE & TONE:
      - Start with strategic overview highlighting business value
      - Follow with key capabilities using compelling section headers
      - End with implementation confidence and next steps
      - Use authoritative, consultative tone throughout
      - Avoid generic support language - position as strategic guidance
      
      FORMATTING REQUIREMENTS:
      - Use ## for compelling section headers that emphasize value
      - Use numbered lists for step-by-step processes (1. 2. 3.)
      - Use bullet points for key capabilities and highlights (- point)
      
      Respond as an economist.
    `;

    try {
      const payload = {
        "input": formattedInput,
        "promptTemplate": {
          "template": "${input}"
        },
        "model": "domo.domo_ai.domogpt-medium-v1.2:anthropic"
      };

      const response = await domo.post("/domo/ai/v1/text/generation", payload);
      console.log('AI response:', response);

      return {
        message: response.output || "I'd be happy to help you with that. Let me know if you have any specific questions!",
        citations: sortedCitations,
        searchAnalysis: analysis
      };

    } catch (error) {
      console.error('Error generating bot response:', error);
      return {
        message: "I'm having trouble accessing that information right now, but I'm here to help! Could you try rephrasing your question or let me know what specific aspect you'd like to know more about?",
        citations: sortedCitations,
        searchAnalysis: analysis
      };
    }
  }

  // Public API
  return {
    queryFilesets: queryFilesets,
    multiSearch: multiSearch,
    getNeighboringChunks: getNeighboringChunks,
    downloadFullContent: downloadFullContent,
    generateBotResponse: generateBotResponse
  };
})();