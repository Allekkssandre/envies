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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      birthday_book_secrets: {
        Row: {
          auth_version: number
          book_id: string
          edit_key: string
          password_hash: string
        }
        Insert: {
          auth_version?: number
          book_id: string
          edit_key: string
          password_hash: string
        }
        Update: {
          auth_version?: number
          book_id?: string
          edit_key?: string
          password_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "birthday_book_secrets_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: true
            referencedRelation: "birthday_books"
            referencedColumns: ["id"]
          },
        ]
      }
      birthday_books: {
        Row: {
          created_at: string
          email: string | null
          id: string
          owner_name: string
          reminders: boolean
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          owner_name: string
          reminders?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          owner_name?: string
          reminders?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      birthday_mails: {
        Row: {
          book_id: string
          created_at: string
          error: string | null
          kinds: string
          sent_on: string
        }
        Insert: {
          book_id: string
          created_at?: string
          error?: string | null
          kinds: string
          sent_on: string
        }
        Update: {
          book_id?: string
          created_at?: string
          error?: string | null
          kinds?: string
          sent_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "birthday_mails_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "birthday_books"
            referencedColumns: ["id"]
          },
        ]
      }
      birthdays: {
        Row: {
          book_id: string
          created_at: string
          day: number
          deleted_at: string | null
          id: string
          list_id: string | null
          month: number
          name: string
          note: string | null
          updated_at: string
          year: number | null
        }
        Insert: {
          book_id: string
          created_at?: string
          day: number
          deleted_at?: string | null
          id?: string
          list_id?: string | null
          month: number
          name: string
          note?: string | null
          updated_at?: string
          year?: number | null
        }
        Update: {
          book_id?: string
          created_at?: string
          day?: number
          deleted_at?: string | null
          id?: string
          list_id?: string | null
          month?: number
          name?: string
          note?: string | null
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "birthdays_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "birthday_books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthdays_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: string
          list_id: string
          name: string
          name_key: string
          position: string
          ref: string
        }
        Insert: {
          created_at?: string
          id?: string
          list_id: string
          name: string
          name_key?: string
          position: string
          ref?: string
        }
        Update: {
          created_at?: string
          id?: string
          list_id?: string
          name?: string
          name_key?: string
          position?: string
          ref?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "list_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      item_tags: {
        Row: {
          item_id: string
          tag_id: string
        }
        Insert: {
          item_id: string
          tag_id: string
        }
        Update: {
          item_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_tags_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          category_id: string | null
          created_at: string
          currency: string | null
          deleted_at: string | null
          description: string | null
          domain: string | null
          fetch_attempts: number
          fetch_error: string | null
          fetch_started_at: string | null
          fetch_status: Database["public"]["Enums"]["fetch_status"]
          fetched_at: string | null
          id: string
          image_candidates: Json
          image_height: number | null
          image_path: string | null
          image_source_url: string | null
          image_width: number | null
          is_favorite: boolean
          list_id: string
          meta: Json
          note: string | null
          position: string
          price_cents: number | null
          price_checked_at: string | null
          price_source: Database["public"]["Enums"]["price_source"] | null
          purchased_at: string | null
          quantity: number
          ref: string
          sorted_at: string | null
          suggested_category_id: string | null
          title: string | null
          updated_at: string
          url: string | null
          url_key: string | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          description?: string | null
          domain?: string | null
          fetch_attempts?: number
          fetch_error?: string | null
          fetch_started_at?: string | null
          fetch_status?: Database["public"]["Enums"]["fetch_status"]
          fetched_at?: string | null
          id?: string
          image_candidates?: Json
          image_height?: number | null
          image_path?: string | null
          image_source_url?: string | null
          image_width?: number | null
          is_favorite?: boolean
          list_id: string
          meta?: Json
          note?: string | null
          position: string
          price_cents?: number | null
          price_checked_at?: string | null
          price_source?: Database["public"]["Enums"]["price_source"] | null
          purchased_at?: string | null
          quantity?: number
          ref?: string
          sorted_at?: string | null
          suggested_category_id?: string | null
          title?: string | null
          updated_at?: string
          url?: string | null
          url_key?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          description?: string | null
          domain?: string | null
          fetch_attempts?: number
          fetch_error?: string | null
          fetch_started_at?: string | null
          fetch_status?: Database["public"]["Enums"]["fetch_status"]
          fetched_at?: string | null
          id?: string
          image_candidates?: Json
          image_height?: number | null
          image_path?: string | null
          image_source_url?: string | null
          image_width?: number | null
          is_favorite?: boolean
          list_id?: string
          meta?: Json
          note?: string | null
          position?: string
          price_cents?: number | null
          price_checked_at?: string | null
          price_source?: Database["public"]["Enums"]["price_source"] | null
          purchased_at?: string | null
          quantity?: number
          ref?: string
          sorted_at?: string | null
          suggested_category_id?: string | null
          title?: string | null
          updated_at?: string
          url?: string | null
          url_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "list_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_suggested_category_id_fkey"
            columns: ["suggested_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      list_redirects: {
        Row: {
          created_at: string
          list_id: string
          old_slug: string
        }
        Insert: {
          created_at?: string
          list_id: string
          old_slug: string
        }
        Update: {
          created_at?: string
          list_id?: string
          old_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_redirects_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "list_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_redirects_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      list_secrets: {
        Row: {
          auth_version: number
          edit_key: string
          list_id: string
          password_hash: string
          read_key: string
          read_password_hash: string | null
          read_version: number
          updated_at: string
        }
        Insert: {
          auth_version?: number
          edit_key: string
          list_id: string
          password_hash: string
          read_key?: string
          read_password_hash?: string | null
          read_version?: number
          updated_at?: string
        }
        Update: {
          auth_version?: number
          edit_key?: string
          list_id?: string
          password_hash?: string
          read_key?: string
          read_password_hash?: string | null
          read_version?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_secrets_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: true
            referencedRelation: "list_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_secrets_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: true
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          ambiance: Database["public"]["Enums"]["ambiance"]
          content_updated_at: string
          created_at: string
          currency: string
          deleted_at: string | null
          description: string | null
          hidden: boolean
          id: string
          is_private: boolean
          owner_name: string
          search_key: string
          slug: string
          title: string
          updated_at: string
        }
        Insert: {
          ambiance?: Database["public"]["Enums"]["ambiance"]
          content_updated_at?: string
          created_at?: string
          currency?: string
          deleted_at?: string | null
          description?: string | null
          hidden?: boolean
          id?: string
          is_private?: boolean
          owner_name: string
          search_key?: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          ambiance?: Database["public"]["Enums"]["ambiance"]
          content_updated_at?: string
          created_at?: string
          currency?: string
          deleted_at?: string | null
          description?: string | null
          hidden?: boolean
          id?: string
          is_private?: boolean
          owner_name?: string
          search_key?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      santas: {
        Row: {
          budget: string | null
          created_at: string
          exchange_date: string | null
          id: string
          launched_at: string | null
          magic_plan: Json | null
          message: string | null
          slug: string
          status: "draft" | "launched"
          title: string
          updated_at: string
        }
        Insert: {
          budget?: string | null
          created_at?: string
          exchange_date?: string | null
          id?: string
          launched_at?: string | null
          magic_plan?: Json | null
          message?: string | null
          slug: string
          status?: "draft" | "launched"
          title: string
          updated_at?: string
        }
        Update: {
          budget?: string | null
          created_at?: string
          exchange_date?: string | null
          id?: string
          launched_at?: string | null
          magic_plan?: Json | null
          message?: string | null
          slug?: string
          status?: "draft" | "launched"
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      santa_secrets: {
        Row: {
          auth_version: number
          edit_key: string
          password_hash: string
          santa_id: string
        }
        Insert: {
          auth_version?: number
          edit_key: string
          password_hash: string
          santa_id: string
        }
        Update: {
          auth_version?: number
          edit_key?: string
          password_hash?: string
          santa_id?: string
        }
        Relationships: []
      }
      santa_themes: {
        Row: {
          id: string
          label: string
          position: number
          santa_id: string
        }
        Insert: {
          id?: string
          label: string
          position: number
          santa_id: string
        }
        Update: {
          id?: string
          label?: string
          position?: number
          santa_id?: string
        }
        Relationships: []
      }
      santa_participants: {
        Row: {
          age: string | null
          assignment: string | null
          clothing_size: string | null
          confirmed_at: string | null
          created_at: string
          email: string
          first_name: string
          id: string
          last_name: string
          list_id: string | null
          mail_error: string | null
          mailed_at: string | null
          opened_at: string | null
          position: number
          renew_link: boolean
          santa_id: string
          shoe_size: string | null
          tastes: string | null
          token_enc: string | null
          token_hash: string | null
        }
        Insert: {
          age?: string | null
          assignment?: string | null
          clothing_size?: string | null
          confirmed_at?: string | null
          created_at?: string
          email: string
          first_name: string
          id?: string
          last_name: string
          list_id?: string | null
          mail_error?: string | null
          mailed_at?: string | null
          opened_at?: string | null
          position: number
          renew_link?: boolean
          santa_id: string
          shoe_size?: string | null
          tastes?: string | null
          token_enc?: string | null
          token_hash?: string | null
        }
        Update: {
          age?: string | null
          assignment?: string | null
          clothing_size?: string | null
          confirmed_at?: string | null
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          list_id?: string | null
          mail_error?: string | null
          mailed_at?: string | null
          opened_at?: string | null
          position?: number
          renew_link?: boolean
          santa_id?: string
          shoe_size?: string | null
          tastes?: string | null
          token_enc?: string | null
          token_hash?: string | null
        }
        Relationships: []
      }
      magic_atouts: {
        Row: {
          created_at: string
          participant_id: string
          round: number
          santa_id: string
          secret: string
        }
        Insert: {
          created_at?: string
          participant_id: string
          round: number
          santa_id: string
          secret: string
        }
        Update: {
          created_at?: string
          participant_id?: string
          round?: number
          santa_id?: string
          secret?: string
        }
        Relationships: []
      }
      magic_flames: {
        Row: {
          created_at: string
          giver: string | null
          lit_round: number | null
          participant_id: string
          passed_to: string | null
          santa_id: string
          secret: string
        }
        Insert: {
          created_at?: string
          giver?: string | null
          lit_round?: number | null
          participant_id: string
          passed_to?: string | null
          santa_id: string
          secret: string
        }
        Update: {
          created_at?: string
          giver?: string | null
          lit_round?: number | null
          participant_id?: string
          passed_to?: string | null
          santa_id?: string
          secret?: string
        }
        Relationships: []
      }
      magic_letters: {
        Row: {
          author: string
          body: string
          round: number
          santa_id: string
          updated_at: string
        }
        Insert: {
          author: string
          body: string
          round: number
          santa_id: string
          updated_at?: string
        }
        Update: {
          author?: string
          body?: string
          round?: number
          santa_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      magic_loupe_votes: {
        Row: {
          created_at: string
          santa_id: string
          targets: string[]
          voter: string
        }
        Insert: {
          created_at?: string
          santa_id: string
          targets: string[]
          voter: string
        }
        Update: {
          created_at?: string
          santa_id?: string
          targets?: string[]
          voter?: string
        }
        Relationships: []
      }
      magic_notes: {
        Row: {
          mark: "suspect" | "innocent"
          owner: string
          santa_id: string
          target: string
        }
        Insert: {
          mark: "suspect" | "innocent"
          owner: string
          santa_id: string
          target: string
        }
        Update: {
          mark?: "suspect" | "innocent"
          owner?: string
          santa_id?: string
          target?: string
        }
        Relationships: []
      }
      magic_games: {
        Row: {
          announce_key_hash: string | null
          announced_at: string | null
          created_at: string
          final_hold: boolean
          magic: number
          reveal: Json | null
          reveal_mailed_at: string | null
          round: number
          blizzard_round: number | null
          round_days: number
          sanction_round: number | null
          santa_id: string
          start_magic: number
          starts_at: string
          status: "waiting" | "playing" | "over" | "revealed"
          trial_until: string | null
          version: number
          winner: "pn" | "gr" | null
          loupe_vote_closed_at: string | null
          loupe_vote_count: number
          loupe_vote_result: Json | null
          loupe_vote_until: string | null
          trial_report_at: string | null
          redemption: Json | null
          redemption_choice: string | null
          redemption_decided_at: string | null
          redemption_sent_at: string | null
        }
        Insert: {
          announce_key_hash?: string | null
          announced_at?: string | null
          created_at?: string
          final_hold?: boolean
          magic: number
          reveal?: Json | null
          reveal_mailed_at?: string | null
          round?: number
          blizzard_round?: number | null
          round_days?: number
          sanction_round?: number | null
          santa_id: string
          start_magic: number
          starts_at: string
          status?: "waiting" | "playing" | "over" | "revealed"
          trial_until?: string | null
          version?: number
          winner?: "pn" | "gr" | null
          loupe_vote_closed_at?: string | null
          loupe_vote_count?: number
          loupe_vote_result?: Json | null
          loupe_vote_until?: string | null
          trial_report_at?: string | null
          redemption?: Json | null
          redemption_choice?: string | null
          redemption_decided_at?: string | null
          redemption_sent_at?: string | null
        }
        Update: {
          announce_key_hash?: string | null
          announced_at?: string | null
          created_at?: string
          final_hold?: boolean
          magic?: number
          reveal?: Json | null
          reveal_mailed_at?: string | null
          round?: number
          blizzard_round?: number | null
          round_days?: number
          sanction_round?: number | null
          santa_id?: string
          start_magic?: number
          starts_at?: string
          status?: "waiting" | "playing" | "over" | "revealed"
          trial_until?: string | null
          version?: number
          winner?: "pn" | "gr" | null
          loupe_vote_closed_at?: string | null
          loupe_vote_count?: number
          loupe_vote_result?: Json | null
          loupe_vote_until?: string | null
          trial_report_at?: string | null
          redemption?: Json | null
          redemption_choice?: string | null
          redemption_decided_at?: string | null
          redemption_sent_at?: string | null
        }
        Relationships: []
      }
      magic_players: {
        Row: {
          trial_prize: "loupe" | null
          out_role: "pn" | "gr" | null
          out_round: number | null
          participant_id: string
          santa_id: string
          secret: string
        }
        Insert: {
          trial_prize?: "loupe" | null
          out_role?: "pn" | "gr" | null
          out_round?: number | null
          participant_id: string
          santa_id: string
          secret: string
        }
        Update: {
          trial_prize?: "loupe" | null
          out_role?: "pn" | "gr" | null
          out_round?: number | null
          participant_id?: string
          santa_id?: string
          secret?: string
        }
        Relationships: []
      }
      magic_rounds: {
        Row: {
          data: Json
          mailed_at: string | null
          resolved_at: string
          round: number
          santa_id: string
        }
        Insert: {
          data: Json
          mailed_at?: string | null
          resolved_at?: string
          round: number
          santa_id: string
        }
        Update: {
          data?: Json
          mailed_at?: string | null
          resolved_at?: string
          round?: number
          santa_id?: string
        }
        Relationships: []
      }
      magic_trials: {
        Row: {
          finished_at: string | null
          participant_id: string
          round: number
          santa_id: string
          secret: string | null
          sequence: string
          started_at: string
          success: boolean | null
        }
        Insert: {
          finished_at?: string | null
          participant_id: string
          round: number
          santa_id: string
          secret?: string | null
          sequence: string
          started_at?: string
          success?: boolean | null
        }
        Update: {
          finished_at?: string | null
          participant_id?: string
          round?: number
          santa_id?: string
          secret?: string | null
          sequence?: string
          started_at?: string
          success?: boolean | null
        }
        Relationships: []
      }
      magic_votes: {
        Row: {
          round: number
          santa_id: string
          target: string
          voter: string
        }
        Insert: {
          round: number
          santa_id: string
          target: string
          voter: string
        }
        Update: {
          round?: number
          santa_id?: string
          target?: string
          voter?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          count: number
          reset_at: string
        }
        Insert: {
          bucket: string
          count: number
          reset_at: string
        }
        Update: {
          bucket?: string
          count?: number
          reset_at?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: Database["public"]["Enums"]["tag_color"]
          created_at: string
          id: string
          list_id: string
          name: string
          name_key: string
          position: string
        }
        Insert: {
          color?: Database["public"]["Enums"]["tag_color"]
          created_at?: string
          id?: string
          list_id: string
          name: string
          name_key?: string
          position: string
        }
        Update: {
          color?: Database["public"]["Enums"]["tag_color"]
          created_at?: string
          id?: string
          list_id?: string
          name?: string
          name_key?: string
          position?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "list_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tags_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      list_summaries: {
        Row: {
          ambiance: Database["public"]["Enums"]["ambiance"] | null
          content_updated_at: string | null
          created_at: string | null
          currency: string | null
          description: string | null
          favorite_count: number | null
          id: string | null
          is_private: boolean | null
          item_count: number | null
          missing_prices: number | null
          owner_name: string | null
          search_key: string | null
          slug: string | null
          thumbs: Json | null
          title: string | null
          total_cents: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      hit_rate_limit: {
        Args: { p_bucket: string; p_max: number; p_window_seconds: number }
        Returns: boolean
      }
      magic_commit: {
        Args: {
          p_santa: string
          p_version: number
          p_game: Json
          p_players: Json
          p_round: Json
        }
        Returns: boolean
      }
      normalize_key: { Args: { p: string }; Returns: string }
      santa_cancel: { Args: { p_santa: string }; Returns: undefined }
      santa_launch: { Args: { p_santa: string; p_rows: Json }; Returns: undefined }
      short_ref: { Args: never; Returns: string }
      trace_access: {
        Args: {
          p_santa: string
          p_participant: string
          p_key: string
          p_device: string | null
          p_ip_hash: string | null
          p_net_hash: string | null
          p_user_agent: string
          p_city: string | null
          p_country: string | null
          p_action: string
        }
        Returns: undefined
      }
    }
    Enums: {
      ambiance: "feuillage" | "ciel" | "ambre"
      fetch_status: "none" | "pending" | "ok" | "partial" | "failed"
      price_source: "page" | "manual" | "import"
      tag_color:
        | "rouille"
        | "ocre"
        | "miel"
        | "olive"
        | "sauge"
        | "ardoise"
        | "prune"
        | "sable"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      ambiance: ["feuillage", "ciel", "ambre"],
      fetch_status: ["none", "pending", "ok", "partial", "failed"],
      price_source: ["page", "manual", "import"],
      tag_color: [
        "rouille",
        "ocre",
        "miel",
        "olive",
        "sauge",
        "ardoise",
        "prune",
        "sable",
      ],
    },
  },
} as const
