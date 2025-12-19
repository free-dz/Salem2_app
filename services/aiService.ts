import { AIExtractedData, InvoiceItem } from '../types';

const apiKey = process.env.EXPO_PUBLIC_OPENROUTER_API_KEY || '';
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = 'google/gemini-2.0-flash-001';

if (!apiKey) {
  console.warn('OpenRouter API key not found. Please set EXPO_PUBLIC_OPENROUTER_API_KEY in .env file');
}

export const extractInvoiceData = async (
  imageBase64: string
): Promise<AIExtractedData> => {
  try {
    // Check if API key exists
    if (!apiKey || apiKey.includes('your') || apiKey.includes('placeholder')) {
      throw new Error('OpenRouter API key not configured. Please set EXPO_PUBLIC_OPENROUTER_API_KEY in .env file');
    }

    // Validate base64
    if (!imageBase64 || imageBase64.length < 100) {
      throw new Error('Invalid image data');
    }

    console.log('Calling OpenRouter API with Gemini 2.0 Flash, base64 length:', imageBase64.length);

    const prompt = `You are analyzing a complete invoice image. Read the ENTIRE invoice including:
1. Header section: Extract the vendor/supplier name, invoice number, date, and any header information
2. Items table: Extract ALL items from the table with their details
3. Footer section: Extract totals, taxes, and any footer information if needed

IMPORTANT: 
- Read the FULL image, not just the table
- Extract the vendor name from the header/top section of the invoice
- Extract the invoice date (look for "Date:", "Invoice Date:", or similar labels)
- Extract ALL items from the items table/list
- For each item, extract: name, quantity, unit_price

Return strictly raw JSON in this format:
{
  "vendor": "vendor name from header or null if not found",
  "invoice_date": "YYYY-MM-DD format or null if not found",
  "items": [
    {
      "name": "item name",
      "quantity": "quantity as string",
      "unit_price": "price as string"
    }
  ]
}

Only return the JSON, no markdown, no code blocks, no explanations.`;

    // OpenRouter uses OpenAI-compatible format with base64 images
    const requestBody = {
      model: MODEL,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: prompt,
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 4000, // Increased to handle larger invoices
    };

    console.log('Sending request to OpenRouter...');
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://salem2-app.com', // Optional: for tracking
        'X-Title': 'Salem2 App', // Optional: for tracking
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(errorMessage);
    }

    const data = await response.json();
    console.log('Received response from OpenRouter');

    // Extract text from response
    const text = data.choices?.[0]?.message?.content || '';
    if (!text) {
      throw new Error('No response from AI model');
    }

    console.log('Response text length:', text.length);
    console.log('Response preview:', text.substring(0, 200));

    // Clean the response - remove markdown code blocks if present
    let cleanedText = text.trim();
    
    // Remove markdown code blocks
    if (cleanedText.includes('```json')) {
      const jsonMatch = cleanedText.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch && jsonMatch[1]) {
        cleanedText = jsonMatch[1].trim();
      } else {
        cleanedText = cleanedText.replace(/```json\n?/g, '').replace(/```\n?/g, '');
      }
    } else if (cleanedText.includes('```')) {
      const codeMatch = cleanedText.match(/```\s*([\s\S]*?)\s*```/);
      if (codeMatch && codeMatch[1]) {
        cleanedText = codeMatch[1].trim();
      } else {
        cleanedText = cleanedText.replace(/```\n?/g, '');
      }
    }

    // Try to fix incomplete JSON
    cleanedText = cleanedText.trim();
    
    // If JSON seems incomplete, try to fix it
    if (!cleanedText.endsWith('}') && !cleanedText.endsWith(']')) {
      // Count open and close braces
      const openBraces = (cleanedText.match(/\{/g) || []).length;
      const closeBraces = (cleanedText.match(/\}/g) || []).length;
      const openBrackets = (cleanedText.match(/\[/g) || []).length;
      const closeBrackets = (cleanedText.match(/\]/g) || []).length;
      
      // Add missing closing brackets
      if (openBrackets > closeBrackets) {
        cleanedText += ']'.repeat(openBrackets - closeBrackets);
      }
      if (openBraces > closeBraces) {
        cleanedText += '}'.repeat(openBraces - closeBraces);
      }
    }

    // Try to extract JSON object if there's extra text
    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanedText = jsonMatch[0];
    }

    console.log('Cleaned text length:', cleanedText.length);
    console.log('Cleaned text preview:', cleanedText.substring(0, 300));

    let parsed: AIExtractedData;
    try {
      parsed = JSON.parse(cleanedText);
    } catch (parseError: any) {
      console.error('JSON parse error:', parseError.message);
      console.error('Failed to parse text:', cleanedText);
      
      // Try to extract partial data
      try {
        // Try to find items array even if JSON is broken
        const itemsMatch = cleanedText.match(/"items"\s*:\s*\[([\s\S]*?)\]/);
        const vendorMatch = cleanedText.match(/"vendor"\s*:\s*"([^"]*)"/);
        const dateMatch = cleanedText.match(/"invoice_date"\s*:\s*"([^"]*)"/);
        
        if (itemsMatch) {
          // Try to parse items manually
          const itemsText = itemsMatch[1];
          const itemMatches = itemsText.matchAll(/\{\s*"name"\s*:\s*"([^"]*)"\s*,\s*"quantity"\s*:\s*"([^"]*)"\s*,\s*"unit_price"\s*:\s*"([^"]*)"\s*\}/g);
          const items: InvoiceItem[] = [];
          
          for (const match of itemMatches) {
            items.push({
              name: match[1],
              quantity: match[2],
              unit_price: match[3],
            });
          }
          
          parsed = {
            vendor: vendorMatch ? vendorMatch[1] : null,
            invoice_date: dateMatch ? dateMatch[1] : null,
            items: items,
          };
          
          console.log('Partially parsed data:', parsed);
        } else {
          throw parseError;
        }
      } catch (fallbackError) {
        throw new Error(`Failed to parse JSON: ${parseError.message}. Response may be incomplete.`);
      }
    }

    console.log('Parsed data:', parsed);

    // Validate and ensure items array exists
    if (!parsed.items || !Array.isArray(parsed.items)) {
      console.warn('No items found in response');
      return { vendor: parsed.vendor, items: [] };
    }

    return parsed;
  } catch (error: any) {
    console.error('Error extracting invoice data:', error);
    const errorMessage = error.message || 'Failed to extract invoice data';
    
    // More specific error messages
    if (errorMessage.includes('API key') || errorMessage.includes('401') || errorMessage.includes('403')) {
      throw new Error('OpenRouter API key invalid or not configured. Please check your .env file and ensure the key is correct.');
    } else if (errorMessage.includes('404') || errorMessage.includes('not found')) {
      throw new Error('Model not available. Please check the model name or your API key has access.');
    } else if (errorMessage.includes('quota') || errorMessage.includes('limit') || errorMessage.includes('429')) {
      throw new Error('API quota exceeded. Please check your OpenRouter account balance.');
    } else if (errorMessage.includes('JSON') || errorMessage.includes('parse')) {
      throw new Error('Failed to parse AI response. Please try again.');
    }
    
    throw new Error(`Failed to process image: ${errorMessage}`);
  }
};
