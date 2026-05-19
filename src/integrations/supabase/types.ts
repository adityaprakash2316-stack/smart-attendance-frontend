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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      attendance_records: {
        Row: {
          bluetooth_device_id: string | null
          bluetooth_rssi: number | null
          bluetooth_verified: boolean
          check_in_time: string
          client_ip: string | null
          created_at: string
          device_score: number | null
          distance_meters: number | null
          final_status: string | null
          gps_score: number | null
          heartbeat_count: number | null
          heartbeat_score: number | null
          heartbeat_status: string | null
          id: string
          last_heartbeat_at: string | null
          latitude: number
          longitude: number
          mesh_peer_count: number | null
          mesh_score: number | null
          mesh_verified: boolean
          network_ssid: string | null
          network_type: string | null
          network_verified: boolean
          session_id: string
          status: string
          student_id: string
          student_name: string
          subject: string | null
          trust_score: number | null
          verified: boolean
          wifi_bssid_match: boolean | null
          wifi_score: number | null
        }
        Insert: {
          bluetooth_device_id?: string | null
          bluetooth_rssi?: number | null
          bluetooth_verified?: boolean
          check_in_time?: string
          client_ip?: string | null
          created_at?: string
          device_score?: number | null
          distance_meters?: number | null
          final_status?: string | null
          gps_score?: number | null
          heartbeat_count?: number | null
          heartbeat_score?: number | null
          heartbeat_status?: string | null
          id?: string
          last_heartbeat_at?: string | null
          latitude: number
          longitude: number
          mesh_peer_count?: number | null
          mesh_score?: number | null
          mesh_verified?: boolean
          network_ssid?: string | null
          network_type?: string | null
          network_verified?: boolean
          session_id: string
          status?: string
          student_id: string
          student_name: string
          subject?: string | null
          trust_score?: number | null
          verified?: boolean
          wifi_bssid_match?: boolean | null
          wifi_score?: number | null
        }
        Update: {
          bluetooth_device_id?: string | null
          bluetooth_rssi?: number | null
          bluetooth_verified?: boolean
          check_in_time?: string
          client_ip?: string | null
          created_at?: string
          device_score?: number | null
          distance_meters?: number | null
          final_status?: string | null
          gps_score?: number | null
          heartbeat_count?: number | null
          heartbeat_score?: number | null
          heartbeat_status?: string | null
          id?: string
          last_heartbeat_at?: string | null
          latitude?: number
          longitude?: number
          mesh_peer_count?: number | null
          mesh_score?: number | null
          mesh_verified?: boolean
          network_ssid?: string | null
          network_type?: string | null
          network_verified?: boolean
          session_id?: string
          status?: string
          student_id?: string
          student_name?: string
          subject?: string | null
          trust_score?: number | null
          verified?: boolean
          wifi_bssid_match?: boolean | null
          wifi_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          admin_id: string | null
          admin_name: string
          created_at: string
          details: Json | null
          id: string
          target_id: string | null
          target_name: string | null
          target_type: string
        }
        Insert: {
          action: string
          admin_id?: string | null
          admin_name: string
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_name?: string | null
          target_type: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          admin_name?: string
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_name?: string | null
          target_type?: string
        }
        Relationships: []
      }
      heartbeats: {
        Row: {
          created_at: string
          device_fingerprint: string | null
          device_valid: boolean | null
          gps_valid: boolean | null
          id: string
          latitude: number
          longitude: number
          network_ssid: string | null
          network_type: string | null
          network_valid: boolean | null
          session_id: string
          status: string
          student_id: string
          student_name: string
        }
        Insert: {
          created_at?: string
          device_fingerprint?: string | null
          device_valid?: boolean | null
          gps_valid?: boolean | null
          id?: string
          latitude: number
          longitude: number
          network_ssid?: string | null
          network_type?: string | null
          network_valid?: boolean | null
          session_id: string
          status?: string
          student_id: string
          student_name: string
        }
        Update: {
          created_at?: string
          device_fingerprint?: string | null
          device_valid?: boolean | null
          gps_valid?: boolean | null
          id?: string
          latitude?: number
          longitude?: number
          network_ssid?: string | null
          network_type?: string | null
          network_valid?: boolean | null
          session_id?: string
          status?: string
          student_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "heartbeats_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      mesh_peer_verifications: {
        Row: {
          created_at: string
          id: string
          session_id: string
          signal_strength: number | null
          verified_student_id: string
          verifier_name: string
          verifier_student_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          session_id: string
          signal_strength?: number | null
          verified_student_id: string
          verifier_name: string
          verifier_student_id: string
        }
        Update: {
          created_at?: string
          id?: string
          session_id?: string
          signal_strength?: number | null
          verified_student_id?: string
          verifier_name?: string
          verifier_student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mesh_peer_verifications_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      message_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_size: number | null
          file_type: string
          file_url: string
          id: string
          message_id: string
        }
        Insert: {
          created_at?: string
          file_name: string
          file_size?: number | null
          file_type?: string
          file_url: string
          id?: string
          message_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number | null
          file_type?: string
          file_url?: string
          id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_recipients: {
        Row: {
          created_at: string
          delivered_at: string | null
          id: string
          message_id: string
          recipient_id: string
          recipient_name: string
          seen_at: string | null
          status: string
        }
        Insert: {
          created_at?: string
          delivered_at?: string | null
          id?: string
          message_id: string
          recipient_id: string
          recipient_name: string
          seen_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          id?: string
          message_id?: string
          recipient_id?: string
          recipient_name?: string
          seen_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_recipients_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          message_type: string
          pinned: boolean
          scheduled_at: string | null
          sender_id: string
          sender_name: string
          sent_at: string | null
          session_id: string | null
          subject: string | null
          target_type: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          message_type?: string
          pinned?: boolean
          scheduled_at?: string | null
          sender_id: string
          sender_name: string
          sent_at?: string | null
          session_id?: string | null
          subject?: string | null
          target_type?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          message_type?: string
          pinned?: boolean
          scheduled_at?: string | null
          sender_id?: string
          sender_name?: string
          sent_at?: string | null
          session_id?: string | null
          subject?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      network_verification_logs: {
        Row: {
          attendance_id: string | null
          client_ip: string | null
          created_at: string
          id: string
          ip_approved: boolean
          network_approved: boolean
          network_ssid: string | null
          network_type: string | null
          session_id: string
          student_id: string
          verified: boolean
        }
        Insert: {
          attendance_id?: string | null
          client_ip?: string | null
          created_at?: string
          id?: string
          ip_approved?: boolean
          network_approved?: boolean
          network_ssid?: string | null
          network_type?: string | null
          session_id: string
          student_id: string
          verified?: boolean
        }
        Update: {
          attendance_id?: string | null
          client_ip?: string | null
          created_at?: string
          id?: string
          ip_approved?: boolean
          network_approved?: boolean
          network_ssid?: string | null
          network_type?: string | null
          session_id?: string
          student_id?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "network_verification_logs_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "network_verification_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          department: string | null
          display_name: string
          id: string
          phone: string | null
          role: string
          student_code: string | null
          teacher_code: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          department?: string | null
          display_name: string
          id: string
          phone?: string | null
          role?: string
          student_code?: string | null
          teacher_code?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          department?: string | null
          display_name?: string
          id?: string
          phone?: string | null
          role?: string
          student_code?: string | null
          teacher_code?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          active: boolean
          approved_ip_prefix: string
          approved_network: string
          bluetooth_id: string
          classroom: string
          created_at: string
          end_time: string | null
          id: string
          latitude: number
          longitude: number
          radius_meters: number
          start_time: string
          subject: string
          teacher_id: string
          wifi_bssid: string | null
          wifi_locked: boolean | null
          wifi_name: string | null
        }
        Insert: {
          active?: boolean
          approved_ip_prefix?: string
          approved_network?: string
          bluetooth_id?: string
          classroom: string
          created_at?: string
          end_time?: string | null
          id?: string
          latitude: number
          longitude: number
          radius_meters?: number
          start_time?: string
          subject: string
          teacher_id: string
          wifi_bssid?: string | null
          wifi_locked?: boolean | null
          wifi_name?: string | null
        }
        Update: {
          active?: boolean
          approved_ip_prefix?: string
          approved_network?: string
          bluetooth_id?: string
          classroom?: string
          created_at?: string
          end_time?: string | null
          id?: string
          latitude?: number
          longitude?: number
          radius_meters?: number
          start_time?: string
          subject?: string
          teacher_id?: string
          wifi_bssid?: string | null
          wifi_locked?: boolean | null
          wifi_name?: string | null
        }
        Relationships: []
      }
      students: {
        Row: {
          created_at: string
          department: string
          device_bound_at: string | null
          device_fingerprint: string | null
          email: string
          id: string
          name: string
          phone: string | null
          semester: number | null
          status: string
          student_code: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          department?: string
          device_bound_at?: string | null
          device_fingerprint?: string | null
          email: string
          id?: string
          name: string
          phone?: string | null
          semester?: number | null
          status?: string
          student_code: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string
          device_bound_at?: string | null
          device_fingerprint?: string | null
          email?: string
          id?: string
          name?: string
          phone?: string | null
          semester?: number | null
          status?: string
          student_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_config: {
        Row: {
          description: string | null
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        Insert: {
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      teachers: {
        Row: {
          created_at: string
          department: string
          email: string
          id: string
          name: string
          phone: string | null
          status: string
          teacher_code: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          department?: string
          email: string
          id?: string
          name: string
          phone?: string | null
          status?: string
          teacher_code: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string
          email?: string
          id?: string
          name?: string
          phone?: string | null
          status?: string
          teacher_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      timetable_entries: {
        Row: {
          class_name: string
          created_at: string
          day_of_week: string
          end_time: string
          id: string
          is_active: boolean | null
          latitude: number | null
          longitude: number | null
          radius_meters: number | null
          room: string
          start_time: string
          subject: string
          teacher_id: string
          updated_at: string
        }
        Insert: {
          class_name: string
          created_at?: string
          day_of_week: string
          end_time: string
          id?: string
          is_active?: boolean | null
          latitude?: number | null
          longitude?: number | null
          radius_meters?: number | null
          room: string
          start_time: string
          subject: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          class_name?: string
          created_at?: string
          day_of_week?: string
          end_time?: string
          id?: string
          is_active?: boolean | null
          latitude?: number | null
          longitude?: number | null
          radius_meters?: number | null
          room?: string
          start_time?: string
          subject?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
