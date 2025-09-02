export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const audioFile = (formData as any).get('audio') as File;

    if (!audioFile) {
      return new Response(JSON.stringify({ 
        error: 'No audio file provided', 
        success: false 
      }), { 
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get OpenAI API key from environment
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ 
        error: 'OpenAI API key not configured', 
        success: false 
      }), { 
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Create FormData for OpenAI API
    const openaiFormData = new FormData();
    openaiFormData.append('file', audioFile);
    openaiFormData.append('model', 'whisper-1');

    // Call OpenAI Whisper API directly
    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
      body: openaiFormData,
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('OpenAI API error:', errorData);
      return new Response(JSON.stringify({ 
        error: 'Transcription service error', 
        success: false 
      }), { 
        status: response.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const transcription = await response.json();

    return new Response(JSON.stringify({ 
      text: transcription.text,
      success: true 
    }), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Transcription error:', error);
    return new Response(JSON.stringify({ 
      error: 'Transcription failed', 
      success: false 
    }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}