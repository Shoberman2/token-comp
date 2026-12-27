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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      ai_models: {
        Row: {
          first_seen_at: string
          is_base: boolean
          last_seen_at: string
          name: string
          provider: string | null
          uses_count: number
        }
        Insert: {
          first_seen_at?: string
          is_base?: boolean
          last_seen_at?: string
          name: string
          provider?: string | null
          uses_count?: number
        }
        Update: {
          first_seen_at?: string
          is_base?: boolean
          last_seen_at?: string
          name?: string
          provider?: string | null
          uses_count?: number
        }
        Relationships: []
      }
      blocks: {
        Row: { blocker_id: string; blocked_id: string; created_at: string }
        Insert: { blocker_id: string; blocked_id: string; created_at?: string }
        Update: Partial<Database["public"]["Tables"]["blocks"]["Insert"]>
        Relationships: [
          { foreignKeyName: "blocks_blocker_id_fkey"; columns: ["blocker_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "blocks_blocked_id_fkey"; columns: ["blocked_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      reports: {
        Row: { id: string; reporter_id: string; burn_id: string | null; reported_user_id: string | null; reason: string; created_at: string }
        Insert: { id?: string; reporter_id: string; burn_id?: string | null; reported_user_id?: string | null; reason: string; created_at?: string }
        Update: Partial<Database["public"]["Tables"]["reports"]["Insert"]>
        Relationships: [
          { foreignKeyName: "reports_reporter_id_fkey"; columns: ["reporter_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "reports_burn_id_fkey"; columns: ["burn_id"]; isOneToOne: false; referencedRelation: "burns"; referencedColumns: ["id"] },
          { foreignKeyName: "reports_reported_user_id_fkey"; columns: ["reported_user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      burns: {
        Row: {
          breakdown: Json | null
          caption: string | null
          cost: number | null
          created_at: string
          id: string
          image_url: string
          model: string
          source: string
          tokens: number
          usage_day: string | null
          user_id: string
        }
        Insert: {
          breakdown?: Json | null
          caption?: string | null
          cost?: number | null
          created_at?: string
          id?: string
          image_url: string
          model?: string
          source?: string
          tokens: number
          usage_day?: string | null
          user_id: string
        }
        Update: {
          breakdown?: Json | null
          caption?: string | null
          cost?: number | null
          created_at?: string
          id?: string
          image_url?: string
          model?: string
          source?: string
          tokens?: number
          usage_day?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "burns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nudges: {
        Row: {
          created_at: string
          day: string
          from_id: string
          id: string
          to_id: string
        }
        Insert: {
          created_at?: string
          day?: string
          from_id: string
          id?: string
          to_id: string
        }
        Update: {
          created_at?: string
          day?: string
          from_id?: string
          id?: string
          to_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nudges_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_to_id_fkey"
            columns: ["to_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          org_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          org_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          join_code: string
          name: string
          slug: string
          visibility: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          join_code?: string
          name: string
          slug: string
          visibility?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          join_code?: string
          name?: string
          slug?: string
          visibility?: string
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
          avatar_url: string | null
          bio: string | null
          company: string | null
          created_at: string
          default_model: string | null
          display_name: string
          handle: string
          id: string
          invited_by: string | null
          join_code: string
          updated_at: string
          website: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          created_at?: string
          default_model?: string | null
          display_name: string
          handle: string
          id: string
          invited_by?: string | null
          join_code?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          created_at?: string
          default_model?: string | null
          display_name?: string
          handle?: string
          id?: string
          invited_by?: string | null
          join_code?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      profile_best_days: {
        Row: {
          day: string | null
          tokens: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "burns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_daily_token_totals: {
        Row: {
          day: string | null
          tokens: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "burns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      contains_objectionable_text: { Args: { input: string }; Returns: boolean }
      delete_my_account: { Args: never; Returns: undefined }
      my_blocked_users: {
        Args: never
        Returns: { id: string; handle: string; display_name: string }[]
      }
      my_join_code: {
        Args: never
        Returns: string
      }
      create_sync_code: { Args: { p_label: string; p_challenge: string }; Returns: string }
      exchange_sync_code: { Args: { p_code: string; p_verifier: string }; Returns: Json }
      create_pair_code: { Args: never; Returns: Json }
      use_pair_code: { Args: { p_code: string; p_label: string }; Returns: Json }
      pair_code_status: { Args: { p_id: string }; Returns: Json }
      revoke_sync_token: { Args: { p_token: string }; Returns: boolean }
      sync_usage: { Args: { p_token: string; p_device: string; p_days: Json }; Returns: Json }
      befriend_with_code: {
        Args: { invite_code: string }
        Returns: {
          avatar_url: string | null
          bio: string | null
          company: string | null
          created_at: string
          default_model: string | null
          display_name: string
          handle: string
          id: string
          invited_by: string | null
          join_code: string
          updated_at: string
          website: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_organization: {
        Args: { org_name: string; org_visibility?: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          join_code: string
          name: string
          slug: string
          visibility: string
        }
        SetofOptions: {
          from: "*"
          to: "organizations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_org_member: { Args: { org: string }; Returns: boolean }
      join_organization: {
        Args: { invite_code: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          join_code: string
          name: string
          slug: string
          visibility: string
        }
        SetofOptions: {
          from: "*"
          to: "organizations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      burn_streak: { Args: { p_user: string }; Returns: number }
      burn_totals: {
        Args: { p_since?: string }
        Returns: { rank: number; user_id: string; total_tokens: number; posts: number; last_burn_at: string }[]
      }
      followed_burns: {
        Args: { p_handle: string; p_limit?: number }
        Returns: Database["public"]["Tables"]["burns"]["Row"][]
        SetofOptions: {
          from: "*"
          to: "burns"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      leaderboard: {
        Args: { p_since?: string; p_limit?: number }
        Returns: {
          rank: number
          handle: string
          display_name: string
          avatar_url: string | null
          total_tokens: number
          posts: number
          top_burn: number
          image_url: string
          model: string
          last_burn_at: string
          streak: number
        }[]
      }
      profile_stats: {
        Args: { p_user: string }
        Returns: {
          posts: number
          total_tokens: number
          best_burn: number
          best_day: string | null
          best_day_tokens: number
          posted_today: boolean
          streak: number
          rank: number | null
        }[]
      }
      site_totals: { Args: never; Returns: { burned: number; posts: number; burners: number }[] }
      friends_leaderboard: {
        Args: { p_since?: string }
        Returns: {
          rank: number | null
          handle: string
          display_name: string
          avatar_url: string | null
          total_tokens: number
          posts: number
          last_burn_at: string | null
          streak: number
          posted_today: boolean
        }[]
      }
      suggested_people: {
        Args: { p_handle: string; p_limit?: number }
        Returns: { handle: string; display_name: string; avatar_url: string | null; total_tokens: number; posts: number }[]
      }
      team_totals: { Args: { p_org: string }; Returns: { user_id: string; total_tokens: number }[] }
      normalize_handle: { Args: { input: string }; Returns: string }
      random_join_code: { Args: never; Returns: string }
      record_ai_model: { Args: { model_name: string }; Returns: string }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
