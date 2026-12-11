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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      api_logs: {
        Row: {
          created_at: string
          endpoint: string
          error_message: string | null
          id: string
          method: string
          payment_id: string | null
          request_id: string
          request_summary: Json | null
          response_code: number | null
          response_summary: Json | null
          response_time: number | null
          success: boolean
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          error_message?: string | null
          id?: string
          method: string
          payment_id?: string | null
          request_id: string
          request_summary?: Json | null
          response_code?: number | null
          response_summary?: Json | null
          response_time?: number | null
          success?: boolean
          transaction_id?: string | null
        }
        Update: {
          created_at?: string
          endpoint?: string
          error_message?: string | null
          id?: string
          method?: string
          payment_id?: string | null
          request_id?: string
          request_summary?: Json | null
          response_code?: number | null
          response_summary?: Json | null
          response_time?: number | null
          success?: boolean
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_logs_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_logs_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      api_settings: {
        Row: {
          created_at: string
          enabled_services: NonNullable<Json>
          encrypted_secret_key: string
          id: string
          last_test_at: string | null
          last_test_message: string | null
          last_test_ok: boolean | null
          max_amount: number | null
          min_amount: number | null
          public_key: string | null
          requests_per_minute: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled_services?: NonNullable<Json>
          encrypted_secret_key: string
          id?: string
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          max_amount?: number | null
          min_amount?: number | null
          public_key?: string | null
          requests_per_minute?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled_services?: NonNullable<Json>
          encrypted_secret_key?: string
          id?: string
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          max_amount?: number | null
          min_amount?: number | null
          public_key?: string | null
          requests_per_minute?: number
          updated_at?: string
        }
        Relationships: []
      }
      balance_entries: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          customer_id: string
          id: string
          kind: string
          note: string | null
          payment_id: string | null
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          customer_id: string
          id?: string
          kind: string
          note?: string | null
          payment_id?: string | null
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          customer_id?: string
          id?: string
          kind?: string
          note?: string | null
          payment_id?: string | null
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "balance_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_entries_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_entries_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_settings: {
        Row: {
          id: boolean
          name: string
          tagline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          name: string
          tagline?: string
          updated_at?: string
        }
        Update: {
          id?: boolean
          name?: string
          tagline?: string
          updated_at?: string
        }
        Relationships: []
      }
      commission_rules: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          max_amount: number | null
          min_amount: number
          percentage: number
          product: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          max_amount?: number | null
          min_amount?: number
          percentage: number
          product: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          max_amount?: number | null
          min_amount?: number
          percentage?: number
          product?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_rules_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_debts: {
        Row: {
          amount: number
          created_at: string
          customer_id: string
          debt_after: number
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          customer_id: string
          debt_after: number
          id?: string
          note?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          customer_id?: string
          debt_after?: number
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_debts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          active: boolean
          balance: number
          created_at: string
          debt: number
          earnings: number
          email: string
          id: string
          invited_at: string | null
          name: string
          phone: string
          rates: NonNullable<Json>
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          balance?: number
          created_at?: string
          debt?: number
          earnings?: number
          email: string
          id?: string
          invited_at?: string | null
          name?: string
          phone?: string
          rates?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          balance?: number
          created_at?: string
          debt?: number
          earnings?: number
          email?: string
          id?: string
          invited_at?: string | null
          name?: string
          phone?: string
          rates?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      login_reports: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          id?: string
          message: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          created_at: string
          dedup_key: string
          event_type: string
          id: string
          order_status: number | null
          payload: NonNullable<Json>
          payment_id: string
          payment_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedup_key: string
          event_type: string
          id?: string
          order_status?: number | null
          payload: NonNullable<Json>
          payment_id: string
          payment_status: string
        }
        Update: {
          created_at?: string
          dedup_key?: string
          event_type?: string
          id?: string
          order_status?: number | null
          payload?: NonNullable<Json>
          payment_id?: string
          payment_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          cib_transaction_id: string | null
          created_at: string
          customer_id: string | null
          email: string
          full_name: string
          id: string
          idempotency_key: string
          last_response: Json | null
          last_verified_at: string | null
          order_number: string | null
          payment_url: string | null
          phone: string
          status: string
          status_message: string | null
          transaction_id: string | null
          updated_at: string
          verification_count: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          cib_transaction_id?: string | null
          created_at?: string
          customer_id?: string | null
          email: string
          full_name: string
          id: string
          idempotency_key: string
          last_response?: Json | null
          last_verified_at?: string | null
          order_number?: string | null
          payment_url?: string | null
          phone: string
          status?: string
          status_message?: string | null
          transaction_id?: string | null
          updated_at?: string
          verification_count?: number
        }
        Update: {
          amount?: number
          cib_transaction_id?: string | null
          created_at?: string
          customer_id?: string | null
          email?: string
          full_name?: string
          id?: string
          idempotency_key?: string
          last_response?: Json | null
          last_verified_at?: string | null
          order_number?: string | null
          payment_url?: string | null
          phone?: string
          status?: string
          status_message?: string | null
          transaction_id?: string | null
          updated_at?: string
          verification_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      request_limits: {
        Row: {
          bucket: string
          request_count: number
          started_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          request_count?: number
          started_at: string
        }
        Update: {
          bucket?: string
          request_count?: number
          started_at?: string
        }
        Relationships: []
      }
      service_categories: {
        Row: {
          active: boolean
          default_percentage: number
          kind: string
          name: string
          slug: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          default_percentage?: number
          kind?: string
          name: string
          slug: string
          sort?: number
        }
        Update: {
          active?: boolean
          default_percentage?: number
          kind?: string
          name?: string
          slug?: string
          sort?: number
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          cost: number | null
          created_at: string
          customer_id: string | null
          id: string
          idempotency_key: string
          last_api_response: Json | null
          last_verified_at: string | null
          local_status: string
          offer: string
          operation_id: string | null
          operator: string
          phone: string
          profit: number | null
          rate_percent: number | null
          service_type: string
          status: string
          status_message: string | null
          transaction_id: string | null
          updated_at: string
          verification_count: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          cost?: number | null
          created_at?: string
          customer_id?: string | null
          id?: string
          idempotency_key: string
          last_api_response?: Json | null
          last_verified_at?: string | null
          local_status?: string
          offer: string
          operation_id?: string | null
          operator: string
          phone: string
          profit?: number | null
          rate_percent?: number | null
          service_type?: string
          status?: string
          status_message?: string | null
          transaction_id?: string | null
          updated_at?: string
          verification_count?: number
        }
        Update: {
          amount?: number
          cost?: number | null
          created_at?: string
          customer_id?: string | null
          id?: string
          idempotency_key?: string
          last_api_response?: Json | null
          last_verified_at?: string | null
          local_status?: string
          offer?: string
          operation_id?: string | null
          operator?: string
          phone?: string
          profit?: number | null
          rate_percent?: number | null
          service_type?: string
          status?: string
          status_message?: string | null
          transaction_id?: string | null
          updated_at?: string
          verification_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_api_limit: {
        Args: { _limit: number; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      manual_settle_transaction: {
        Args: { _note: string; _outcome: string; _transaction: string }
        Returns: Json
      }
      move_customer_balance: {
        Args: {
          _amount: number
          _customer: string
          _kind: string
          _note: string
          _transaction: string
        }
        Returns: number
      }
      move_customer_debt: {
        Args: { _amount: number; _customer: string; _note: string }
        Returns: number
      }
      move_customer_earnings: {
        Args: {
          _amount: number
          _customer: string
          _kind: string
          _note: string
          _transaction: string
        }
        Returns: number
      }
      settle_paid_payment: { Args: { _payment: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin"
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
      app_role: ["admin"],
    },
  },
} as const
