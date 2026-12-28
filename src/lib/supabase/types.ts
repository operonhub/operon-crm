export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      reservas_agent_runs: {
        Row: {
          id: string; prospect_id: string; status: string; lease_id: string | null; context_version: string | null;
          model_started_at: string | null; audio_started_at: string | null; result: Json | null; error_code: string | null;
          approval: string; approved_message: string | null; appointment_id: string | null; delivery_state: string;
          delivery_lease: string | null; provider_message_id: string | null; requested_by: string | null;
          source_message_id: string | null; decided_by: string | null; decided_at: string | null; created_at: string; finished_at: string | null;
        }
        Insert: { id: string; prospect_id: string }
        Update: { status?: string }
        Relationships: []
      }
      activities: {
        Row: {
          body: string | null
          completed: boolean
          completed_at: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          id: string
          opportunity_id: string | null
          owner_id: string | null
          project_id: string | null
          type: Database["public"]["Enums"]["activity_type"]
          updated_at: string
        }
        Insert: {
          body?: string | null
          completed?: boolean
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          opportunity_id?: string | null
          owner_id?: string | null
          project_id?: string | null
          type?: Database["public"]["Enums"]["activity_type"]
          updated_at?: string
        }
        Update: {
          body?: string | null
          completed?: boolean
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          opportunity_id?: string | null
          owner_id?: string | null
          project_id?: string | null
          type?: Database["public"]["Enums"]["activity_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_approvals: {
        Row: {
          action_summary: string
          action_type: string
          agent_id: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          rationale: string | null
          requested_at: string
          requested_by: string | null
          run_id: string | null
          status: Database["public"]["Enums"]["agent_approval_status"]
        }
        Insert: {
          action_summary: string
          action_type: string
          agent_id: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          rationale?: string | null
          requested_at?: string
          requested_by?: string | null
          run_id?: string | null
          status?: Database["public"]["Enums"]["agent_approval_status"]
        }
        Update: {
          action_summary?: string
          action_type?: string
          agent_id?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          rationale?: string | null
          requested_at?: string
          requested_by?: string | null
          run_id?: string | null
          status?: Database["public"]["Enums"]["agent_approval_status"]
        }
        Relationships: [
          {
            foreignKeyName: "agent_approvals_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_approvals_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_approvals_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_approvals_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_runs: {
        Row: {
          agent_id: string
          client_id: string | null
          created_at: string
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          id: string
          initiated_by: string | null
          input_summary: string | null
          output_summary: string | null
          project_id: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["agent_run_status"]
          trigger_kind: string
        }
        Insert: {
          agent_id: string
          client_id?: string | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          initiated_by?: string | null
          input_summary?: string | null
          output_summary?: string | null
          project_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["agent_run_status"]
          trigger_kind?: string
        }
        Update: {
          agent_id?: string
          client_id?: string | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          initiated_by?: string | null
          input_summary?: string | null
          output_summary?: string | null
          project_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["agent_run_status"]
          trigger_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      agents: {
        Row: {
          allowed_actions: string[]
          approval_required_actions: string[]
          archived_at: string | null
          channels: string[]
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          instructions: string | null
          name: string
          owner_id: string | null
          prohibited_actions: string[]
          purpose: string | null
          slug: string
          status: Database["public"]["Enums"]["agent_status"]
          tools: string[]
          updated_at: string
        }
        Insert: {
          allowed_actions?: string[]
          approval_required_actions?: string[]
          archived_at?: string | null
          channels?: string[]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          instructions?: string | null
          name: string
          owner_id?: string | null
          prohibited_actions?: string[]
          purpose?: string | null
          slug: string
          status?: Database["public"]["Enums"]["agent_status"]
          tools?: string[]
          updated_at?: string
        }
        Update: {
          allowed_actions?: string[]
          approval_required_actions?: string[]
          archived_at?: string | null
          channels?: string[]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          instructions?: string | null
          name?: string
          owner_id?: string | null
          prohibited_actions?: string[]
          purpose?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["agent_status"]
          tools?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agents_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_handoffs: {
        Row: {
          conversation_id: string
          created_at: string
          from_profile_id: string
          id: string
          note: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["collaboration_request_status"]
          to_profile_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          from_profile_id: string
          id?: string
          note?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["collaboration_request_status"]
          to_profile_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          from_profile_id?: string
          id?: string
          note?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["collaboration_request_status"]
          to_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_handoffs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_handoffs_from_profile_id_fkey"
            columns: ["from_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_handoffs_to_profile_id_fkey"
            columns: ["to_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_conversations: {
        Row: {
          archived_at: string | null
          context_id: string | null
          context_type: string
          created_at: string
          hermes_session_id: string | null
          id: string
          owner_user_id: string
          title: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          context_id?: string | null
          context_type?: string
          created_at?: string
          hermes_session_id?: string | null
          id?: string
          owner_user_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          context_id?: string | null
          context_type?: string
          created_at?: string
          hermes_session_id?: string | null
          id?: string
          owner_user_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      assistant_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          source_metadata: Json | null
          status: string
        }
        Insert: {
          content?: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          source_metadata?: Json | null
          status?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          source_metadata?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_profiles: {
        Row: {
          created_at: string
          custom_preferences: string | null
          display_name: string
          geek_reference_frequency: string
          humor_level: string
          id: string
          preferred_language: string
          preferred_response_format: string
          preferred_user_name: string
          proactivity_level: string
          technical_level: string
          tone: string
          updated_at: string
          user_id: string
          verbosity: string
        }
        Insert: {
          created_at?: string
          custom_preferences?: string | null
          display_name?: string
          geek_reference_frequency?: string
          humor_level?: string
          id?: string
          preferred_language?: string
          preferred_response_format?: string
          preferred_user_name?: string
          proactivity_level?: string
          technical_level?: string
          tone?: string
          updated_at?: string
          user_id: string
          verbosity?: string
        }
        Update: {
          created_at?: string
          custom_preferences?: string | null
          display_name?: string
          geek_reference_frequency?: string
          humor_level?: string
          id?: string
          preferred_language?: string
          preferred_response_format?: string
          preferred_user_name?: string
          proactivity_level?: string
          technical_level?: string
          tone?: string
          updated_at?: string
          user_id?: string
          verbosity?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          metadata: Json | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          created_at: string
          created_by: string | null
          environment: Database["public"]["Enums"]["automation_env"]
          id: string
          last_result: string | null
          last_run_at: string | null
          n8n_url: string | null
          n8n_workflow_id: string | null
          name: string
          project_id: string | null
          secret_ref: string | null
          status: Database["public"]["Enums"]["automation_status"]
          trigger: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          environment?: Database["public"]["Enums"]["automation_env"]
          id?: string
          last_result?: string | null
          last_run_at?: string | null
          n8n_url?: string | null
          n8n_workflow_id?: string | null
          name: string
          project_id?: string | null
          secret_ref?: string | null
          status?: Database["public"]["Enums"]["automation_status"]
          trigger?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          environment?: Database["public"]["Enums"]["automation_env"]
          id?: string
          last_result?: string | null
          last_run_at?: string | null
          n8n_url?: string | null
          n8n_workflow_id?: string | null
          name?: string
          project_id?: string | null
          secret_ref?: string | null
          status?: Database["public"]["Enums"]["automation_status"]
          trigger?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      business_units: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_units_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          channel: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          ends_on: string | null
          goal: string | null
          id: string
          name: string
          segment: string | null
          starts_on: string | null
          updated_at: string
        }
        Insert: {
          channel?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          goal?: string | null
          id?: string
          name: string
          segment?: string | null
          starts_on?: string | null
          updated_at?: string
        }
        Update: {
          channel?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          goal?: string | null
          id?: string
          name?: string
          segment?: string | null
          starts_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          archive_reason: string | null
          archived_at: string | null
          archived_by: string | null
          business_unit_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          opportunity_id: string | null
          organization_id: string | null
          owner_id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["client_status"]
          updated_at: string
        }
        Insert: {
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          business_unit_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          opportunity_id?: string | null
          organization_id?: string | null
          owner_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["client_status"]
          updated_at?: string
        }
        Update: {
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          business_unit_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          opportunity_id?: string | null
          organization_id?: string | null
          owner_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["client_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          id: string
          linkedin: string | null
          notes: string | null
          organization_id: string | null
          phone: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          id?: string
          linkedin?: string | null
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          id?: string
          linkedin?: string | null
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          author_id: string
          body: string
          conversation_id: string
          created_at: string
          edited_at: string | null
          id: string
          message_kind: string
        }
        Insert: {
          author_id: string
          body: string
          conversation_id: string
          created_at?: string
          edited_at?: string | null
          id?: string
          message_kind?: string
        }
        Update: {
          author_id?: string
          body?: string
          conversation_id?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          message_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          profile_id: string
        }
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          profile_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          agent_id: string | null
          archived_at: string | null
          assigned_to: string | null
          channel: Database["public"]["Enums"]["conversation_channel"]
          client_id: string | null
          context_type: string
          created_at: string
          created_by: string
          financial_record_id: string | null
          id: string
          last_message_at: string
          opportunity_id: string | null
          project_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["conversation_status"]
          task_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          agent_id?: string | null
          archived_at?: string | null
          assigned_to?: string | null
          channel?: Database["public"]["Enums"]["conversation_channel"]
          client_id?: string | null
          context_type?: string
          created_at?: string
          created_by: string
          financial_record_id?: string | null
          id?: string
          last_message_at?: string
          opportunity_id?: string | null
          project_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          task_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          archived_at?: string | null
          assigned_to?: string | null
          channel?: Database["public"]["Enums"]["conversation_channel"]
          client_id?: string | null
          context_type?: string
          created_at?: string
          created_by?: string
          financial_record_id?: string | null
          id?: string
          last_message_at?: string
          opportunity_id?: string | null
          project_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          task_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "financial_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "financial_records_operational"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_updates: {
        Row: {
          blocker: string | null
          created_at: string
          id: string
          needs_help: boolean
          next_focus: string | null
          profile_id: string
          progress: string
          update_date: string
          updated_at: string
        }
        Insert: {
          blocker?: string | null
          created_at?: string
          id?: string
          needs_help?: boolean
          next_focus?: string | null
          profile_id: string
          progress: string
          update_date?: string
          updated_at?: string
        }
        Update: {
          blocker?: string | null
          created_at?: string
          id?: string
          needs_help?: boolean
          next_focus?: string | null
          profile_id?: string
          progress?: string
          update_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_updates_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      decisions: {
        Row: {
          body: string | null
          conversation_id: string
          decided_at: string
          decided_by: string
          id: string
          superseded_by: string | null
          title: string
        }
        Insert: {
          body?: string | null
          conversation_id: string
          decided_at?: string
          decided_by: string
          id?: string
          superseded_by?: string | null
          title: string
        }
        Update: {
          body?: string | null
          conversation_id?: string
          decided_at?: string
          decided_by?: string
          id?: string
          superseded_by?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "decisions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_partner_reimbursements: {
        Row: {
          created_at: string
          created_by: string | null
          financial_payment_id: string
          id: string
          note: string | null
          payment_method_id: string | null
          reimbursed_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          financial_payment_id: string
          id?: string
          note?: string | null
          payment_method_id?: string | null
          reimbursed_on?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          financial_payment_id?: string
          id?: string
          note?: string | null
          payment_method_id?: string | null
          reimbursed_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_partner_reimbursements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_partner_reimbursements_financial_payment_id_fkey"
            columns: ["financial_payment_id"]
            isOneToOne: true
            referencedRelation: "financial_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_partner_reimbursements_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "finance_payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_payment_methods: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          currency: string
          id: string
          institution: string | null
          last_four: string | null
          method_type: string
          name: string
          owner_label: string | null
          owner_profile_id: string | null
          owner_type: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          institution?: string | null
          last_four?: string | null
          method_type: string
          name: string
          owner_label?: string | null
          owner_profile_id?: string | null
          owner_type?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          institution?: string | null
          last_four?: string | null
          method_type?: string
          name?: string
          owner_label?: string | null
          owner_profile_id?: string | null
          owner_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_payment_methods_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_payment_methods_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_recurring_items: {
        Row: {
          active: boolean
          auto_paid: boolean
          business_unit_id: string
          category: string
          client_id: string | null
          concept: string
          contact_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          default_paid_by_profile_id: string | null
          default_payment_method_id: string | null
          end_date: string | null
          exchange_rate_type: string
          expense_kind: string | null
          frequency: string
          id: string
          manual_exchange_rate: number | null
          next_due_date: string
          notes: string | null
          project_id: string | null
          recognition_months: number
          record_type: string
          total_amount: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          auto_paid?: boolean
          business_unit_id: string
          category: string
          client_id?: string | null
          concept: string
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          default_paid_by_profile_id?: string | null
          default_payment_method_id?: string | null
          end_date?: string | null
          exchange_rate_type?: string
          expense_kind?: string | null
          frequency?: string
          id?: string
          manual_exchange_rate?: number | null
          next_due_date: string
          notes?: string | null
          project_id?: string | null
          recognition_months?: number
          record_type: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          auto_paid?: boolean
          business_unit_id?: string
          category?: string
          client_id?: string | null
          concept?: string
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          default_paid_by_profile_id?: string | null
          default_payment_method_id?: string | null
          end_date?: string | null
          exchange_rate_type?: string
          expense_kind?: string | null
          frequency?: string
          id?: string
          manual_exchange_rate?: number | null
          next_due_date?: string
          notes?: string | null
          project_id?: string | null
          recognition_months?: number
          record_type?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_recurring_items_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_recurring_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_recurring_items_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_recurring_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_payments: {
        Row: {
          amount: number
          amount_ars: number | null
          created_at: string
          created_by: string | null
          exchange_rate: number | null
          exchange_rate_at: string | null
          exchange_rate_type: string
          financial_record_id: string
          id: string
          note: string | null
          paid_by_profile_id: string | null
          paid_on: string
          payment_method_id: string | null
        }
        Insert: {
          amount: number
          amount_ars?: number | null
          created_at?: string
          created_by?: string | null
          exchange_rate?: number | null
          exchange_rate_at?: string | null
          exchange_rate_type?: string
          financial_record_id: string
          id?: string
          note?: string | null
          paid_by_profile_id?: string | null
          paid_on?: string
          payment_method_id?: string | null
        }
        Update: {
          amount?: number
          amount_ars?: number | null
          created_at?: string
          created_by?: string | null
          exchange_rate?: number | null
          exchange_rate_at?: string | null
          exchange_rate_type?: string
          financial_record_id?: string
          id?: string
          note?: string | null
          paid_by_profile_id?: string | null
          paid_on?: string
          payment_method_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_payments_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "financial_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_payments_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "financial_records_operational"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_payments_paid_by_profile_id_fkey"
            columns: ["paid_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_payments_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "finance_payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_record_history: {
        Row: {
          change_type: string
          changed_at: string
          changed_by: string | null
          financial_record_id: string
          id: number
          next_data: Json | null
          note: string | null
          previous_data: Json | null
        }
        Insert: {
          change_type: string
          changed_at?: string
          changed_by?: string | null
          financial_record_id: string
          id?: never
          next_data?: Json | null
          note?: string | null
          previous_data?: Json | null
        }
        Update: {
          change_type?: string
          changed_at?: string
          changed_by?: string | null
          financial_record_id?: string
          id?: never
          next_data?: Json | null
          note?: string | null
          previous_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_record_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_record_history_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "financial_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_record_history_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "financial_records_operational"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_records: {
        Row: {
          accrual_date: string
          amount_ars: number | null
          business_unit_id: string
          cancel_reason: string | null
          canceled_at: string | null
          canceled_by: string | null
          category: string
          client_id: string | null
          concept: string
          contact_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          default_paid_by_profile_id: string | null
          default_payment_method_id: string | null
          due_date: string | null
          exchange_rate: number | null
          exchange_rate_at: string | null
          exchange_rate_type: string
          expense_kind: string | null
          id: string
          notes: string | null
          paid_amount: number
          paid_at: string | null
          project_id: string | null
          recognition_months: number
          record_type: string
          recurring_item_id: string | null
          total_amount: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          accrual_date?: string
          amount_ars?: number | null
          business_unit_id?: string
          cancel_reason?: string | null
          canceled_at?: string | null
          canceled_by?: string | null
          category?: string
          client_id?: string | null
          concept: string
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          default_paid_by_profile_id?: string | null
          default_payment_method_id?: string | null
          due_date?: string | null
          exchange_rate?: number | null
          exchange_rate_at?: string | null
          exchange_rate_type?: string
          expense_kind?: string | null
          id?: string
          notes?: string | null
          paid_amount?: number
          paid_at?: string | null
          project_id?: string | null
          recognition_months?: number
          record_type: string
          recurring_item_id?: string | null
          total_amount: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accrual_date?: string
          amount_ars?: number | null
          business_unit_id?: string
          cancel_reason?: string | null
          canceled_at?: string | null
          canceled_by?: string | null
          category?: string
          client_id?: string | null
          concept?: string
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          default_paid_by_profile_id?: string | null
          default_payment_method_id?: string | null
          due_date?: string | null
          exchange_rate?: number | null
          exchange_rate_at?: string | null
          exchange_rate_type?: string
          expense_kind?: string | null
          id?: string
          notes?: string | null
          paid_amount?: number
          paid_at?: string | null
          project_id?: string | null
          recognition_months?: number
          record_type?: string
          recurring_item_id?: string | null
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_records_business_unit_id_fkey"
            columns: ["business_unit_id"]
            isOneToOne: false
            referencedRelation: "business_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_canceled_by_fkey"
            columns: ["canceled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_default_paid_by_profile_id_fkey"
            columns: ["default_paid_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_default_payment_method_id_fkey"
            columns: ["default_payment_method_id"]
            isOneToOne: false
            referencedRelation: "finance_payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_recurring_item_fkey"
            columns: ["recurring_item_id"]
            isOneToOne: false
            referencedRelation: "finance_recurring_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ingest_config: {
        Row: {
          id: number
          secret: string
        }
        Insert: {
          id?: number
          secret: string
        }
        Update: {
          id?: number
          secret?: string
        }
        Relationships: []
      }
      ingest_errors: {
        Row: {
          created_at: string
          error: string
          id: number
          payload: Json | null
        }
        Insert: {
          created_at?: string
          error: string
          id?: never
          payload?: Json | null
        }
        Update: {
          created_at?: string
          error?: string
          id?: never
          payload?: Json | null
        }
        Relationships: []
      }
      leads: {
        Row: {
          campaign_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          external_id: string | null
          id: string
          notes: string | null
          organization_id: string | null
          owner_id: string | null
          segment: string | null
          service_interest: Database["public"]["Enums"]["service_type"] | null
          source: Database["public"]["Enums"]["lead_source"]
          source_url: string | null
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          campaign_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          owner_id?: string | null
          segment?: string | null
          service_interest?: Database["public"]["Enums"]["service_type"] | null
          source?: Database["public"]["Enums"]["lead_source"]
          source_url?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          campaign_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          owner_id?: string | null
          segment?: string | null
          service_interest?: Database["public"]["Enums"]["service_type"] | null
          source?: Database["public"]["Enums"]["lead_source"]
          source_url?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_mentions: {
        Row: {
          created_at: string
          message_id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          message_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_mentions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string | null
          conversation_id: string | null
          created_at: string
          href: string | null
          id: string
          message_id: string | null
          notification_type: string
          read_at: string | null
          recipient_id: string
          title: string
        }
        Insert: {
          actor_id?: string | null
          body?: string | null
          conversation_id?: string | null
          created_at?: string
          href?: string | null
          id?: string
          message_id?: string | null
          notification_type: string
          read_at?: string | null
          recipient_id: string
          title: string
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          conversation_id?: string | null
          created_at?: string
          href?: string | null
          id?: string
          message_id?: string | null
          notification_type?: string
          read_at?: string | null
          recipient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          contact_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          estimated_value: number | null
          expected_close_date: string | null
          id: string
          lead_id: string | null
          lost_reason: string | null
          next_action: string | null
          next_action_date: string | null
          organization_id: string | null
          owner_id: string | null
          probability: number | null
          service_type: Database["public"]["Enums"]["service_type"] | null
          stage: Database["public"]["Enums"]["opportunity_stage"]
          title: string
          updated_at: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          estimated_value?: number | null
          expected_close_date?: string | null
          id?: string
          lead_id?: string | null
          lost_reason?: string | null
          next_action?: string | null
          next_action_date?: string | null
          organization_id?: string | null
          owner_id?: string | null
          probability?: number | null
          service_type?: Database["public"]["Enums"]["service_type"] | null
          stage?: Database["public"]["Enums"]["opportunity_stage"]
          title: string
          updated_at?: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          estimated_value?: number | null
          expected_close_date?: string | null
          id?: string
          lead_id?: string | null
          lost_reason?: string | null
          next_action?: string | null
          next_action_date?: string | null
          organization_id?: string | null
          owner_id?: string | null
          probability?: number | null
          service_type?: Database["public"]["Enums"]["service_type"] | null
          stage?: Database["public"]["Enums"]["opportunity_stage"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          city: string | null
          country: string | null
          created_at: string
          created_by: string | null
          domain: string | null
          id: string
          industry: string | null
          linkedin: string | null
          name: string
          notes: string | null
          size: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          domain?: string | null
          id?: string
          industry?: string | null
          linkedin?: string | null
          name: string
          notes?: string | null
          size?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          domain?: string | null
          id?: string
          industry?: string | null
          linkedin?: string | null
          name?: string
          notes?: string | null
          size?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      project_agents: {
        Row: {
          agent_id: string
          created_at: string
          created_by: string | null
          project_id: string
          responsibility: string | null
        }
        Insert: {
          agent_id: string
          created_at?: string
          created_by?: string | null
          project_id: string
          responsibility?: string | null
        }
        Update: {
          agent_id?: string
          created_at?: string
          created_by?: string | null
          project_id?: string
          responsibility?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_agents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_agents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_blockers: {
        Row: {
          created_at: string
          created_by: string | null
          detail: string | null
          id: string
          owner_id: string | null
          project_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          detail?: string | null
          id?: string
          owner_id?: string | null
          project_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          detail?: string | null
          id?: string
          owner_id?: string | null
          project_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_blockers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_blockers_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_blockers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_blockers_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_collaborators: {
        Row: {
          created_at: string
          created_by: string | null
          profile_id: string
          project_id: string
          responsibility: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          profile_id: string
          project_id: string
          responsibility?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          profile_id?: string
          project_id?: string
          responsibility?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_collaborators_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_collaborators_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_collaborators_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          position: number
          project_id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          position?: number
          project_id: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          position?: number
          project_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          archived_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          owner_id: string | null
          position: number
          priority: Database["public"]["Enums"]["priority_level"]
          project_id: string
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          owner_id?: string | null
          position?: number
          priority?: Database["public"]["Enums"]["priority_level"]
          project_id: string
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          owner_id?: string | null
          position?: number
          priority?: Database["public"]["Enums"]["priority_level"]
          project_id?: string
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          archive_reason: string | null
          archived_at: string | null
          archived_by: string | null
          area: string
          client_id: string | null
          conversion_goal: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          engagement_kind: string
          id: string
          kpi: string | null
          links: Json
          name: string
          operational_type: string | null
          opportunity_id: string | null
          owner_id: string | null
          scope: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          type: Database["public"]["Enums"]["service_type"]
          updated_at: string
        }
        Insert: {
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          area?: string
          client_id?: string | null
          conversion_goal?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          engagement_kind?: string
          id?: string
          kpi?: string | null
          links?: Json
          name: string
          operational_type?: string | null
          opportunity_id?: string | null
          owner_id?: string | null
          scope?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          type: Database["public"]["Enums"]["service_type"]
          updated_at?: string
        }
        Update: {
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          area?: string
          client_id?: string | null
          conversion_goal?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          engagement_kind?: string
          id?: string
          kpi?: string | null
          links?: Json
          name?: string
          operational_type?: string | null
          opportunity_id?: string | null
          owner_id?: string | null
          scope?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          type?: Database["public"]["Enums"]["service_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      review_requests: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          note: string | null
          requested_by: string
          requested_from: string
          resolved_at: string | null
          status: Database["public"]["Enums"]["collaboration_request_status"]
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          note?: string | null
          requested_by: string
          requested_from: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["collaboration_request_status"]
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          note?: string | null
          requested_by?: string
          requested_from?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["collaboration_request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "review_requests_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_requests_requested_from_fkey"
            columns: ["requested_from"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          avatar_url: string | null
          connected_at: string | null
          created_at: string
          display_name: string | null
          follower_count: number | null
          id: string
          is_active: boolean
          last_synced_at: string | null
          platform: string
          profile_url: string | null
          updated_at: string
          username: string | null
          zernio_account_id: string
          zernio_profile_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          connected_at?: string | null
          created_at?: string
          display_name?: string | null
          follower_count?: number | null
          id?: string
          is_active?: boolean
          last_synced_at?: string | null
          platform: string
          profile_url?: string | null
          updated_at?: string
          username?: string | null
          zernio_account_id: string
          zernio_profile_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          connected_at?: string | null
          created_at?: string
          display_name?: string | null
          follower_count?: number | null
          id?: string
          is_active?: boolean
          last_synced_at?: string | null
          platform?: string
          profile_url?: string | null
          updated_at?: string
          username?: string | null
          zernio_account_id?: string
          zernio_profile_id?: string | null
        }
        Relationships: []
      }
      social_conversations: {
        Row: {
          assigned_to: string | null
          client_id: string | null
          created_at: string
          id: string
          last_inbound_at: string | null
          last_message_at: string | null
          last_message_preview: string | null
          last_read_at: string | null
          last_read_by: string | null
          lead_id: string | null
          opportunity_id: string | null
          participant_avatar_url: string | null
          participant_external_id: string | null
          participant_handle: string | null
          participant_name: string | null
          platform: string
          social_account_id: string
          status: string
          unread_count: number
          updated_at: string
          zernio_conversation_id: string
        }
        Insert: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          last_inbound_at?: string | null
          last_message_at?: string | null
          last_message_preview?: string | null
          last_read_at?: string | null
          last_read_by?: string | null
          lead_id?: string | null
          opportunity_id?: string | null
          participant_avatar_url?: string | null
          participant_external_id?: string | null
          participant_handle?: string | null
          participant_name?: string | null
          platform: string
          social_account_id: string
          status?: string
          unread_count?: number
          updated_at?: string
          zernio_conversation_id: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          last_inbound_at?: string | null
          last_message_at?: string | null
          last_message_preview?: string | null
          last_read_at?: string | null
          last_read_by?: string | null
          lead_id?: string | null
          opportunity_id?: string | null
          participant_avatar_url?: string | null
          participant_external_id?: string | null
          participant_handle?: string | null
          participant_name?: string | null
          platform?: string
          social_account_id?: string
          status?: string
          unread_count?: number
          updated_at?: string
          zernio_conversation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_conversations_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_messages: {
        Row: {
          attachments: Json | null
          body: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          delivery_status: string
          direction: string
          error: Json | null
          id: string
          sent_at: string
          sent_by: string | null
          zernio_message_id: string | null
        }
        Insert: {
          attachments?: Json | null
          body?: string | null
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          delivery_status?: string
          direction: string
          error?: Json | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          zernio_message_id?: string | null
        }
        Update: {
          attachments?: Json | null
          body?: string | null
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          delivery_status?: string
          direction?: string
          error?: Json | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          zernio_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "social_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_messages_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          caption: string | null
          created_at: string
          format: string
          id: string
          is_ad: boolean
          media_type: string | null
          metrics_synced_at: string | null
          permalink: string | null
          platform: string
          published_at: string | null
          social_account_id: string
          thumbnail_url: string | null
          updated_at: string
          video_duration_seconds: number | null
          zernio_post_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          format?: string
          id?: string
          is_ad?: boolean
          media_type?: string | null
          metrics_synced_at?: string | null
          permalink?: string | null
          platform: string
          published_at?: string | null
          social_account_id: string
          thumbnail_url?: string | null
          updated_at?: string
          video_duration_seconds?: number | null
          zernio_post_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          format?: string
          id?: string
          is_ad?: boolean
          media_type?: string | null
          metrics_synced_at?: string | null
          permalink?: string | null
          platform?: string
          published_at?: string | null
          social_account_id?: string
          thumbnail_url?: string | null
          updated_at?: string
          video_duration_seconds?: number | null
          zernio_post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_metrics: {
        Row: {
          avg_watch_time_ms: number | null
          captured_at: string
          captured_on: string
          comments: number
          follows: number
          id: string
          impressions: number
          likes: number
          post_id: string
          profile_views: number
          reach: number
          saves: number
          shares: number
          skip_rate: number | null
          views: number
        }
        Insert: {
          avg_watch_time_ms?: number | null
          captured_at?: string
          captured_on?: string
          comments?: number
          follows?: number
          id?: string
          impressions?: number
          likes?: number
          post_id: string
          profile_views?: number
          reach?: number
          saves?: number
          shares?: number
          skip_rate?: number | null
          views?: number
        }
        Update: {
          avg_watch_time_ms?: number | null
          captured_at?: string
          captured_on?: string
          comments?: number
          follows?: number
          id?: string
          impressions?: number
          likes?: number
          post_id?: string
          profile_views?: number
          reach?: number
          saves?: number
          shares?: number
          skip_rate?: number | null
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "social_post_metrics_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_stories: {
        Row: {
          created_at: string
          expires_at: string | null
          first_seen_at: string
          id: string
          last_seen_at: string
          media_type: string | null
          permalink: string | null
          posted_at: string
          social_account_id: string
          thumbnail_url: string | null
          zernio_story_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          media_type?: string | null
          permalink?: string | null
          posted_at: string
          social_account_id: string
          thumbnail_url?: string | null
          zernio_story_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          media_type?: string | null
          permalink?: string | null
          posted_at?: string
          social_account_id?: string
          thumbnail_url?: string | null
          zernio_story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_stories_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_story_metrics: {
        Row: {
          captured_at: string
          exits: number
          id: string
          profile_visits: number
          reach: number
          replies: number
          story_id: string
          taps_back: number
          taps_forward: number
          views: number
        }
        Insert: {
          captured_at?: string
          exits?: number
          id?: string
          profile_visits?: number
          reach?: number
          replies?: number
          story_id: string
          taps_back?: number
          taps_forward?: number
          views?: number
        }
        Update: {
          captured_at?: string
          exits?: number
          id?: string
          profile_visits?: number
          reach?: number
          replies?: number
          story_id?: string
          taps_back?: number
          taps_forward?: number
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "social_story_metrics_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "social_stories"
            referencedColumns: ["id"]
          },
        ]
      }
      social_follower_stats: {
        Row: {
          captured_at: string
          captured_on: string
          follower_count: number
          gained: number | null
          id: string
          lost: number | null
          social_account_id: string
        }
        Insert: {
          captured_at?: string
          captured_on?: string
          follower_count: number
          gained?: number | null
          id?: string
          lost?: number | null
          social_account_id: string
        }
        Update: {
          captured_at?: string
          captured_on?: string
          follower_count?: number
          gained?: number | null
          id?: string
          lost?: number | null
          social_account_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_follower_stats_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_sync_state: {
        Row: {
          cursor: string | null
          items_synced: number
          last_error: string | null
          last_run_at: string | null
          last_success_at: string | null
          metadata: Json | null
          sync_key: string
          updated_at: string
        }
        Insert: {
          cursor?: string | null
          items_synced?: number
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          metadata?: Json | null
          sync_key: string
          updated_at?: string
        }
        Update: {
          cursor?: string | null
          items_synced?: number
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          metadata?: Json | null
          sync_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      social_webhook_events: {
        Row: {
          error_message: string | null
          event_type: string
          id: string
          payload: Json
          processed_at: string | null
          received_at: string
          status: string
          zernio_event_id: string
        }
        Insert: {
          error_message?: string | null
          event_type: string
          id?: string
          payload: Json
          processed_at?: string | null
          received_at?: string
          status?: string
          zernio_event_id: string
        }
        Update: {
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: Json
          processed_at?: string | null
          received_at?: string
          status?: string
          zernio_event_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      financial_records_operational: {
        Row: {
          balance: number | null
          canceled_at: string | null
          client_id: string | null
          concept: string | null
          created_at: string | null
          created_by: string | null
          currency: string | null
          due_date: string | null
          id: string | null
          notes: string | null
          operational_status: string | null
          paid_amount: number | null
          paid_at: string | null
          project_id: string | null
          record_type: string | null
          total_amount: number | null
          updated_at: string | null
        }
        Insert: {
          balance?: never
          canceled_at?: string | null
          client_id?: string | null
          concept?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          due_date?: string | null
          id?: string | null
          notes?: string | null
          operational_status?: never
          paid_amount?: number | null
          paid_at?: string | null
          project_id?: string | null
          record_type?: string | null
          total_amount?: number | null
          updated_at?: string | null
        }
        Update: {
          balance?: never
          canceled_at?: string | null
          client_id?: string | null
          concept?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          due_date?: string | null
          id?: string | null
          notes?: string | null
          operational_status?: never
          paid_amount?: number | null
          paid_at?: string | null
          project_id?: string | null
          record_type?: string | null
          total_amount?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      prepare_reservas_first_contact_batch: { Args: { p_count: number; p_mode?: string }; Returns: Json }
      approve_reservas_first_contact_batch: { Args: { p_batch_id: string }; Returns: Json }
      cancel_reservas_first_contact_batch: { Args: { p_batch_id: string }; Returns: Json }
      get_reservas_first_contact_batches: { Args: never; Returns: Json }
      update_reservas_first_contact_draft: { Args: { p_item_id: string; p_body: string }; Returns: Json }
      claim_reservas_first_contact_manual: { Args: { p_item_id: string }; Returns: Json }
      complete_reservas_first_contact_manual: { Args: { p_item_id: string; p_status: string; p_provider_message_id?: string; p_error?: string }; Returns: Json }
      create_client_with_maintenance: {
        Args: {
          p_business_unit_id: string
          p_exchange_rate_type?: string | null
          p_maintenance_amount?: number | null
          p_maintenance_currency?: string | null
          p_maintenance_next_due_date?: string | null
          p_notes: string | null
          p_organization_id: string
          p_owner_id: string
        }
        Returns: string
      }
      delete_financial_records: {
        Args: { p_ids: string[] }
        Returns: number
      }
      create_internal_notification: {
        Args: {
          p_body?: string
          p_conversation_id?: string
          p_href?: string
          p_notification_type: string
          p_recipient_id: string
          p_title: string
        }
        Returns: string
      }
      create_team_message: {
        Args: {
          p_agent_id?: string
          p_assigned_to?: string
          p_body: string
          p_client_id?: string
          p_conversation_id?: string
          p_financial_record_id?: string
          p_mention_ids?: string[]
          p_opportunity_id?: string
          p_project_id?: string
          p_task_id?: string
          p_title?: string
        }
        Returns: Json
      }
      ingest_lead: {
        Args: { p_payload: Json; p_secret: string }
        Returns: Json
      }
      reservas_contact_blocked: {
        Args: { p_lead_id: string }
        Returns: boolean
      }
      ingest_reservas_prospect: {
        Args: { p_payload: Json; p_secret: string }
        Returns: Json
      }
      ingest_reservas_event: {
        Args: { p_payload: Json; p_secret: string }
        Returns: Json
      }
      record_reservas_event: {
        Args: { p_payload: Json }
        Returns: Json
      }
      link_reservas_conversation: {
        Args: { p_prospect_id: string; p_conversation_id: string }
        Returns: Json
      }
      get_reservas_contact_state: {
        Args: { p_secret: string; p_prospect_id: string }
        Returns: Json
      }
      request_reservas_agent: {
        Args: { p_prospect_id: string; p_request_id: string }
        Returns: Json
      }
      reservas_agent_command: {
        Args: { p_secret: string; p_payload: Json }
        Returns: Json
      }
      review_reservas_agent: {
        Args: { p_run_id: string; p_decision: string; p_message?: string }
        Returns: Json
      }
      get_reservas_agent_panel: { Args: never; Returns: Json }
      poll_reservas_agent: { Args: { p_secret: string }; Returns: Json }
      get_reservas_review_summary: { Args: never; Returns: Json }
      get_reservas_review_inbox: { Args: { p_bucket?: string }; Returns: Json }
      get_reservas_season_panel: { Args: never; Returns: Json }
      set_reservas_prospect_place: {
        Args: { p_secret: string; p_prospect_id: string; p_locality: string; p_province?: string }
        Returns: Json
      }
      manage_crm_calendar: { Args: { p_payload: Json }; Returns: Json }
      get_crm_calendar: { Args: { p_from: string; p_to: string }; Returns: Json }
      get_reservas_sales_panel: {
        Args: { p_page?: number; p_search?: string; p_stage?: string; p_attention?: string }
        Returns: Json
      }
      get_reservas_sales_export_page: {
        Args: { p_after?: string }
        Returns: Json
      }
      ingest_social_event: {
        Args: {
          p_account_external_id: string | null
          p_conversation: Json
          p_event_id: string
          p_event_type: string
          p_message: Json
          p_payload: Json
          p_secret: string
        }
        Returns: Json
      }
      is_conversation_participant: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      is_internal_admin: { Args: never; Returns: boolean }
      is_internal_member: { Args: never; Returns: boolean }
      mark_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      owns_assistant_conversation: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
    }
    Enums: {
      activity_type: "nota" | "llamada" | "email" | "reunion" | "tarea"
      agent_approval_status: "pending" | "approved" | "rejected" | "cancelled"
      agent_run_status:
        | "queued"
        | "running"
        | "succeeded"
        | "failed"
        | "cancelled"
      agent_status: "draft" | "active" | "paused" | "archived"
      automation_env: "produccion" | "staging" | "desarrollo"
      automation_status:
        | "discovery"
        | "construccion"
        | "activo"
        | "pausado"
        | "monitoreo"
      client_status: "activo" | "pausado" | "finalizado"
      collaboration_request_status:
        | "pending"
        | "accepted"
        | "resolved"
        | "rejected"
        | "cancelled"
      conversation_channel: "team" | "client" | "system"
      conversation_status: "open" | "resolved" | "archived"
      lead_source:
        | "scraping"
        | "lista_manual"
        | "referido"
        | "formulario"
        | "campana"
        | "inbound"
        | "n8n"
        | "otro"
      lead_status: "nuevo" | "calificado" | "descartado" | "convertido"
      opportunity_stage:
        | "nuevo"
        | "por_investigar"
        | "contactado"
        | "respondio"
        | "reunion_agendada"
        | "diagnostico_propuesta"
        | "negociacion"
        | "ganado"
        | "perdido"
        | "no_califica"
      priority_level: "baja" | "media" | "alta" | "urgente"
      project_status:
        | "discovery"
        | "en_progreso"
        | "revision"
        | "entregado"
        | "activo"
        | "pausado"
        | "cerrado"
      service_type:
        | "landing_page"
        | "automation"
        | "lead_generation"
        | "package"
      task_status: "pendiente" | "en_progreso" | "bloqueada" | "completada"
      user_role: "admin" | "operador"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      activity_type: ["nota", "llamada", "email", "reunion", "tarea"],
      agent_approval_status: ["pending", "approved", "rejected", "cancelled"],
      agent_run_status: [
        "queued",
        "running",
        "succeeded",
        "failed",
        "cancelled",
      ],
      agent_status: ["draft", "active", "paused", "archived"],
      automation_env: ["produccion", "staging", "desarrollo"],
      automation_status: [
        "discovery",
        "construccion",
        "activo",
        "pausado",
        "monitoreo",
      ],
      client_status: ["activo", "pausado", "finalizado"],
      collaboration_request_status: [
        "pending",
        "accepted",
        "resolved",
        "rejected",
        "cancelled",
      ],
      conversation_channel: ["team", "client", "system"],
      conversation_status: ["open", "resolved", "archived"],
      lead_source: [
        "scraping",
        "lista_manual",
        "referido",
        "formulario",
        "campana",
        "inbound",
        "n8n",
        "otro",
      ],
      lead_status: ["nuevo", "calificado", "descartado", "convertido"],
      opportunity_stage: [
        "nuevo",
        "por_investigar",
        "contactado",
        "respondio",
        "reunion_agendada",
        "diagnostico_propuesta",
        "negociacion",
        "ganado",
        "perdido",
        "no_califica",
      ],
      priority_level: ["baja", "media", "alta", "urgente"],
      project_status: [
        "discovery",
        "en_progreso",
        "revision",
        "entregado",
        "activo",
        "pausado",
        "cerrado",
      ],
      service_type: [
        "landing_page",
        "automation",
        "lead_generation",
        "package",
      ],
      task_status: ["pendiente", "en_progreso", "bloqueada", "completada"],
      user_role: ["admin", "operador"],
    },
  },
} as const
