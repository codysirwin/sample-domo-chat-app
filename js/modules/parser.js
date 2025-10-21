// Parser module for CSV parsing and content extraction
const ParserModule = (function() {

  function generateText(enrichedResults, query) {
    console.log('Processing search results for query:', query);

    const matches = enrichedResults.matches || [];
    const processedResults = [];

    matches.forEach((match, index) => {
      try {
        let urlName = null;
        let articleTitle = null;
        
        // Extract from full CSV content if available
        if (match.fullContent && typeof match.fullContent === 'string') {
          console.log('Extracting metadata from full content...');
          const extracted = extractFromCSV(match.fullContent);
          urlName = extracted.urlName;
          articleTitle = extracted.title;
        }
        
        // Fallback: Extract from file path
        if (!urlName && match.metadata && match.metadata.path) {
          const pathExtracted = extractFromPath(match.metadata.path);
          urlName = pathExtracted.urlName;
          articleTitle = pathExtracted.title;
        }

        const resultObj = {
          index: index + 1,
          originalText: match.content && match.content.text ? match.content.text : 'No content available',
          fullContent: match.fullContent || null,
          path: match.metadata ? match.metadata.path : 'Unknown',
          fileId: match.metadata ? match.metadata.fileId : 'Unknown',
          urlName: urlName,
          articleTitle: articleTitle,
          score: match.score,
          createdAt: match.metadata ? match.metadata.createdAt : null,
          parsedContent: []
        };

        // Parse content - prioritize full content over snippet
        if (match.fullContent && typeof match.fullContent === 'string') {
          console.log('Using full content for parsing');
          resultObj.parsedContent = parseCSVContent(match.fullContent);
        } else if (match.content && match.content.text) {
          console.log('Using snippet content for parsing');
          resultObj.parsedContent = [{
            text: match.content.text,
            metadata: {}
          }];
        }

        // Ensure we have some content
        if (resultObj.parsedContent.length === 0) {
          resultObj.parsedContent.push({
            text: match.content && match.content.text ? match.content.text : 'No content available',
            metadata: {
              source: match.metadata ? match.metadata.path : 'Unknown',
              document_type: 'Snippet'
            }
          });
        }

        processedResults.push(resultObj);
        
      } catch (error) {
        console.error('Error processing match:', error);
        processedResults.push({
          index: index + 1,
          originalText: match.content && match.content.text ? match.content.text : 'Unable to parse content',
          fullContent: match.fullContent || null,
          path: match.metadata ? match.metadata.path : 'Unknown',
          fileId: match.metadata ? match.metadata.fileId : 'Unknown',
          urlName: null,
          articleTitle: null,
          score: match.score,
          createdAt: match.metadata ? match.metadata.createdAt : null,
          parsedContent: [{
            text: match.content && match.content.text ? match.content.text : 'Unable to parse content',
            metadata: {}
          }]
        });
      }
    });

    console.log('Final processed results:', processedResults);

    return {
      query: query,
      results: processedResults,
      totalResults: processedResults.length
    };
  }

  function extractFromPath(filePath) {
    try {
      const fileName = filePath.split('/').pop() || filePath;
      const baseName = fileName.replace(/\.csv$/i, '');
      
      const match = baseName.match(/^(\d{12})_(.+)$/);
      if (match) {
        const urlName = match[1];
        const title = match[2].replace(/_/g, ' ').trim();
        return { urlName, title };
      }
      
      const numberMatch = baseName.match(/(\d{12})/);
      if (numberMatch) {
        const urlName = numberMatch[1];
        const title = baseName.replace(/\d{12}[_-]?/g, '').replace(/_/g, ' ').trim();
        return { urlName, title: title || 'Support Article' };
      }
      
      return { urlName: null, title: null };
    } catch (error) {
      console.error('Error extracting from path:', error);
      return { urlName: null, title: null };
    }
  }

  function extractFromCSV(csvContent) {
    try {
      const lines = csvContent.split(/\r?\n/);
      if (lines.length < 2) return { urlName: null, title: null };

      const headers = parseCSVLine(lines[0]);
      const urlNameIndex = headers.findIndex(h => h.toUpperCase().replace(/"/g, '').trim() === 'URLNAME');
      const titleIndex = headers.findIndex(h => h.toUpperCase().replace(/"/g, '').trim() === 'TITLE');

      if (urlNameIndex === -1) return { urlName: null, title: null };

      const values = parseCSVLine(lines[1]);
      const urlName = urlNameIndex >= 0 && values[urlNameIndex] ? 
        values[urlNameIndex].replace(/"/g, '').trim() : null;
      const title = titleIndex >= 0 && values[titleIndex] ? 
        values[titleIndex].replace(/"/g, '').trim() : null;

      return { urlName, title };
    } catch (error) {
      console.error('Error extracting from CSV:', error);
      return { urlName: null, title: null };
    }
  }

  function parseCSVContent(csvContent) {
    try {
      const lines = csvContent.split(/\r?\n/);
      if (lines.length < 2) return [];

      const headers = parseCSVLine(lines[0]);
      const articleBodyIndex = headers.findIndex(h => h.toUpperCase().replace(/"/g, '').trim() === 'ARTICLE_BODY__C');
      
      const parsed = [];
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === '') continue;
        
        const values = parseCSVLine(lines[i]);
        const metadata = {};
        
        headers.forEach((header, idx) => {
          if (values[idx]) {
            metadata[header.replace(/"/g, '').trim()] = values[idx].replace(/"/g, '').trim();
          }
        });

        const text = articleBodyIndex >= 0 && values[articleBodyIndex] ? 
          values[articleBodyIndex].replace(/"/g, '').trim() : 
          (values[0] ? values[0].replace(/"/g, '').trim() : '');

        parsed.push({ text, metadata });
      }

      return parsed;
    } catch (error) {
      console.error('Error parsing CSV content:', error);
      return [];
    }
  }

  function parseCSVLine(line) {
    const values = [];
    let inQuotes = false;
    let currentValue = '';
    let i = 0;

    while (i < line.length) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"' && !inQuotes) {
        inQuotes = true;
      } else if (char === '"' && nextChar === '"' && inQuotes) {
        currentValue += '"';
        i++;
      } else if (char === '"' && inQuotes) {
        inQuotes = false;
      } else if (char === ',' && !inQuotes) {
        values.push(currentValue);
        currentValue = '';
      } else {
        currentValue += char;
      }
      i++;
    }

    values.push(currentValue);
    return values;
  }

  // Public API
  return {
    generateText: generateText,
    extractFromPath: extractFromPath,
    extractFromCSV: extractFromCSV,
    parseCSVContent: parseCSVContent
  };
})();