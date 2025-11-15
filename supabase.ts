import { createClient } from '@supabase/supabase-js';

// Initialize the Supabase client with environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  db: {
    schema: 'public',
  },
  auth: {
    persistSession: false,
  },
});

// Function to save agent data
export async function saveAgent(agentData: any) {
  try {
    // Prepare the agent data for Supabase
    const agentPayload = {
      company_name: agentData.companyName,
      industry: agentData.industry,
      sub_industry: agentData.subIndustry,
      data_points: agentData.dataPoints || [],
      custom_instructions: agentData.customInstructions || '',
      voice: agentData.voice,
      greeting_message: agentData.greetingMessage || '',
      agent_type: agentData.agentType,
      selected_gender: agentData.selectedGender,
      summary: agentData.summary || '',
    };

    console.log('Saving agent data:', agentPayload);

    // Insert or update the agent
    const { data, error } = await supabase
      .from('agents')
      .upsert(agentPayload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      console.error('Supabase error:', error);
      throw error;
    }

    // If there's a test session, save it
    if (agentData.testTranscript && agentData.testTranscript.length > 0) {
      await saveAgentSession(data.id, agentData.testTranscript);
    }

    return { data };
  } catch (error) {
    console.error('Error saving agent:', error);
    return { error };
  }
}

// Function to save agent session
export async function saveAgentSession(agentId: string, transcript: any[]) {
  try {
    const { data, error } = await supabase
      .from('agent_sessions')
      .insert({
        agent_id: agentId,
        transcript: transcript,
        structured_data: extractStructuredData(transcript)
      })
      .select()
      .single();

    if (error) throw error;
    return { data };
  } catch (error) {
    console.error('Error saving agent session:', error);
    return { error };
  }
}

// Helper function to extract structured data from transcript
function extractStructuredData(transcript: any[]) {
  const structuredData: Record<string, string> = {};
  
  // Extract key-value pairs from the transcript
  transcript.forEach(entry => {
    if (entry.text && typeof entry.text === 'string') {
      // Simple pattern matching for key-value pairs like "Name: John"
      const matches = entry.text.match(/([^:]+):\s*(.+)/);
      if (matches && matches.length >= 3) {
        const key = matches[1].trim();
        const value = matches[2].trim();
        if (key && value) {
          structuredData[key] = value;
        }
      }
    }
  });
  
  return structuredData;
}

// Function to get all agents
export async function getAllAgents() {
  try {
    const { data, error } = await supabase
      .from('agents')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return { data };
  } catch (error) {
    console.error('Error getting agents:', error);
    return { error };
  }
}

// Function to get agent by ID with sessions
export async function getAgentWithSessions(agentId: string) {
  try {
    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agentId)
      .single();

    if (agentError) throw agentError;

    const { data: sessions, error: sessionsError } = await supabase
      .from('agent_sessions')
      .select('*')
      .eq('agent_id', agentId)
      .order('created_at', { ascending: false });

    if (sessionsError) throw sessionsError;

    return { 
      data: {
        ...agent,
        sessions: sessions || []
      } 
    };
  } catch (error) {
    console.error('Error getting agent with sessions:', error);
    return { error };
  }
}
