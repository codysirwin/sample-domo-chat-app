// Query Analysis Module for understanding user intent and generating better search queries
const QueryAnalyzer = (function() {

  async function analyzeQuery(userQuery) {
    const analysisPrompt = `
Analyze this Domo support question and extract key information:

USER QUESTION: "${userQuery}"

Extract and return in this JSON format:
{
  "intent": "how-to|troubleshooting|conceptual|comparison|setup",
  "entities": ["specific products, features, or processes mentioned"],
  "userLevel": "beginner|intermediate|advanced",
  "questionType": "step-by-step|explanation|error-fixing|best-practices",
  "keywords": ["main search terms"],
  "synonyms": ["alternative terms to search for"],
  "priority": "high|medium|low"
}

Focus on Domo-specific terms like: connectors, datasets, cards, dashboards, ETL, DataFlows, Workbench, PDP, Beast Mode, etc.
    `;

    try {
      const payload = {
        "input": analysisPrompt,
        "promptTemplate": {"template": "${input}"},
        "model": "domo.domo_ai.domogpt-small-v1:anthropic"
      };

      const response = await domo.post("/domo/ai/v1/text/generation", payload);
      console.log('Query analysis response:', response);
      
      // Parse JSON response
      const analysisText = response.output || '{}';
      let analysis;
      
      try {
        analysis = JSON.parse(analysisText);
      } catch (jsonError) {
        console.warn('Failed to parse analysis JSON, using fallback');
        analysis = createFallbackAnalysis(userQuery);
      }
      
      return analysis;
    } catch (error) {
      console.error('Error analyzing query:', error);
      return createFallbackAnalysis(userQuery);
    }
  }

  function createFallbackAnalysis(userQuery) {
    const lowercaseQuery = userQuery.toLowerCase();
    
    // Simple keyword detection for fallback
    const entities = [];
    const keywords = [];
    
    // Domo-specific entity detection
    const domoEntities = ['connector', 'dataset', 'card', 'dashboard', 'dataflow', 'workbench', 'pdp', 'beast mode', 'etl', 'chart'];
    domoEntities.forEach(entity => {
      if (lowercaseQuery.includes(entity)) {
        entities.push(entity);
        keywords.push(entity);
      }
    });
    
    // Determine intent
    let intent = 'how-to';
    if (lowercaseQuery.includes('error') || lowercaseQuery.includes('problem') || lowercaseQuery.includes('issue')) {
      intent = 'troubleshooting';
    } else if (lowercaseQuery.includes('what is') || lowercaseQuery.includes('explain')) {
      intent = 'conceptual';
    } else if (lowercaseQuery.includes('vs') || lowercaseQuery.includes('versus') || lowercaseQuery.includes('compare')) {
      intent = 'comparison';
    }
    
    return {
      intent: intent,
      entities: entities,
      userLevel: 'intermediate',
      questionType: 'step-by-step',
      keywords: keywords.length > 0 ? keywords : userQuery.split(' ').slice(0, 3),
      synonyms: [],
      priority: 'high'
    };
  }

  async function generateSearchQueries(userQuery, analysis) {
    const queryPrompt = `
Based on this analysis, generate 3-5 targeted search queries for a Domo knowledge base:

ORIGINAL QUERY: "${userQuery}"
INTENT: ${analysis.intent}
ENTITIES: ${analysis.entities.join(', ')}
USER LEVEL: ${analysis.userLevel}

Generate search queries that:
1. Use specific Domo terminology
2. Include synonyms and related terms
3. Are optimized for finding relevant support articles
4. Cover different aspects of the question

Return as JSON array:
["query1", "query2", "query3", "query4", "query5"]
    `;

    try {
      const payload = {
        "input": queryPrompt,
        "promptTemplate": {"template": "${input}"},
        "model": "domo.domo_ai.domogpt-small-v1:anthropic"
      };

      const response = await domo.post("/domo/ai/v1/text/generation", payload);
      
      try {
        const queries = JSON.parse(response.output || '[]');
        return Array.isArray(queries) ? queries : [userQuery];
      } catch (jsonError) {
        console.warn('Failed to parse search queries JSON');
        return generateFallbackQueries(userQuery, analysis);
      }
    } catch (error) {
      console.error('Error generating search queries:', error);
      return generateFallbackQueries(userQuery, analysis);
    }
  }

  function generateFallbackQueries(userQuery, analysis) {
    const queries = [userQuery];
    
    // Add entity-specific queries
    if (analysis.entities.length > 0) {
      analysis.entities.forEach(entity => {
        queries.push(`${entity} ${analysis.intent}`);
      });
    }
    
    // Add intent-specific variations
    if (analysis.intent === 'how-to') {
      queries.push(`how to ${userQuery}`);
      queries.push(`step by step ${userQuery}`);
    } else if (analysis.intent === 'troubleshooting') {
      queries.push(`fix ${userQuery}`);
      queries.push(`error ${userQuery}`);
    }
    
    return queries.slice(0, 5);
  }

  // Public API
  return {
    analyzeQuery: analyzeQuery,
    generateSearchQueries: generateSearchQueries
  };
})();