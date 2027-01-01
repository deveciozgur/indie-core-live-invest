/**
 * Supabase veritabanı tipleri — supabase/migrations/001_init.sql ile birebir eşleşir.
 *
 * `supabase gen types typescript` çıktısıyla aynı yapıdadır; şema değiştiğinde
 * bu dosya CLI ile yeniden üretilebilir:
 *   npx supabase gen types typescript --project-id <ref> --schema public > src/types/database.ts
 * (Elle eklenen yardımcı tipler dosyanın sonundadır; yeniden üretimde korunmalıdır.)
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13";
  };
  public: {
    Tables: {
      startups: {
        Row: {
          id: string;
          name: string;
          tagline: string;
          description: string;
          logo_url: string | null;
          founders: string | null;
          pitch_order: number;
          total_raised: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          tagline?: string;
          description?: string;
          logo_url?: string | null;
          founders?: string | null;
          pitch_order: number;
          total_raised?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          tagline?: string;
          description?: string;
          logo_url?: string | null;
          founders?: string | null;
          pitch_order?: number;
          total_raised?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      event_config: {
        Row: {
          id: number;
          stage_mode: Database["public"]["Enums"]["stage_mode"];
          active_startup_id: string | null;
          investment_scope: Database["public"]["Enums"]["investment_scope"];
          initial_budget: number;
          sound_enabled: boolean;
          data_version: number;
          ticker_message: string | null;
          registration_open: boolean;
          join_alert_per_min: number;
          list_version: number;
          admin_sessions_valid_after: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          stage_mode?: Database["public"]["Enums"]["stage_mode"];
          active_startup_id?: string | null;
          investment_scope?: Database["public"]["Enums"]["investment_scope"];
          initial_budget?: number;
          sound_enabled?: boolean;
          data_version?: number;
          ticker_message?: string | null;
          registration_open?: boolean;
          join_alert_per_min?: number;
          list_version?: number;
          admin_sessions_valid_after?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          stage_mode?: Database["public"]["Enums"]["stage_mode"];
          active_startup_id?: string | null;
          investment_scope?: Database["public"]["Enums"]["investment_scope"];
          initial_budget?: number;
          sound_enabled?: boolean;
          data_version?: number;
          ticker_message?: string | null;
          registration_open?: boolean;
          join_alert_per_min?: number;
          list_version?: number;
          admin_sessions_valid_after?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_config_active_startup_id_fkey";
            columns: ["active_startup_id"];
            isOneToOne: false;
            referencedRelation: "startups";
            referencedColumns: ["id"];
          },
        ];
      };
      investors: {
        Row: {
          id: string;
          device_fingerprint: string;
          nickname: string;
          remaining_budget: number;
          total_invested: number;
          last_invested_at: string | null;
          is_banned: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          device_fingerprint: string;
          nickname: string;
          remaining_budget: number;
          total_invested?: number;
          last_invested_at?: string | null;
          is_banned?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          device_fingerprint?: string;
          nickname?: string;
          remaining_budget?: number;
          total_invested?: number;
          last_invested_at?: string | null;
          is_banned?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      investments: {
        Row: {
          id: string;
          investor_id: string;
          startup_id: string;
          investor_nickname: string;
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          investor_id: string;
          startup_id: string;
          investor_nickname: string;
          amount: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          investor_id?: string;
          startup_id?: string;
          investor_nickname?: string;
          amount?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "investments_investor_id_fkey";
            columns: ["investor_id"];
            isOneToOne: false;
            referencedRelation: "investors";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "investments_startup_id_fkey";
            columns: ["startup_id"];
            isOneToOne: false;
            referencedRelation: "startups";
            referencedColumns: ["id"];
          },
        ];
      };
      error_events: {
        Row: {
          id: string;
          fingerprint: string;
          source: string;
          route: string;
          message: string;
          stack: string;
          build: string;
          count: number;
          first_seen: string;
          last_seen: string;
        };
        Insert: {
          id?: string;
          fingerprint: string;
          source: string;
          route?: string;
          message: string;
          stack?: string;
          build?: string;
          count?: number;
          first_seen?: string;
          last_seen?: string;
        };
        Update: {
          id?: string;
          fingerprint?: string;
          source?: string;
          route?: string;
          message?: string;
          stack?: string;
          build?: string;
          count?: number;
          first_seen?: string;
          last_seen?: string;
        };
        Relationships: [];
      };
      admin_login_attempts: {
        Row: { key: string; count: number; window_start: string };
        Insert: { key: string; count?: number; window_start?: string };
        Update: { key?: string; count?: number; window_start?: string };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      register_or_get_investor: {
        Args: { p_fingerprint: string; p_nickname?: string | null };
        Returns: {
          investor_id: string;
          nickname: string;
          remaining_budget: number;
          total_invested: number;
          is_new: boolean;
          is_banned: boolean;
        }[];
      };
      execute_investment: {
        Args: { p_investor_id: string; p_startup_id: string; p_amount: number; p_investment_id?: string | null };
        Returns: {
          remaining_budget: number;
          total_invested: number;
          startup_total: number;
          investment_id: string;
        }[];
      };
      execute_investment_for_device: {
        Args: { p_fingerprint: string; p_startup_id: string; p_amount: number; p_request_id?: string | null };
        Returns: {
          remaining_budget: number;
          total_invested: number;
          startup_total: number;
          investment_id: string;
        }[];
      };
      reorder_startups: {
        Args: { p_ids: string[] };
        Returns: undefined;
      };
      admin_rename_investor: {
        Args: { p_investor_id: string; p_nickname: string };
        Returns: undefined;
      };
      admin_set_investor_banned: {
        Args: { p_investor_id: string; p_banned: boolean; p_void_investments?: boolean };
        Returns: { voided_count: number; voided_amount: number }[];
      };
      reset_event_data: {
        Args: { p_delete_investors?: boolean };
        Returns: undefined;
      };
      get_event_stats: {
        Args: { p_recent_limit?: number };
        Returns: {
          investor_count: number;
          investment_count: number;
          total_invested: number;
          recent_joins: Json;
        }[];
      };
      get_awards: {
        Args: Record<PropertyKey, never>;
        Returns: {
          whale: Json;
          fastest_finger: Json;
          most_generous: Json;
          crowd_favorite: Json;
        }[];
      };
      get_join_rate: {
        Args: Record<PropertyKey, never>;
        Returns: {
          joins_last_minute: number;
          alert_threshold: number;
        }[];
      };
      get_active_investors: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      log_error_event: {
        Args: { p_source: string; p_route: string; p_message: string; p_stack?: string; p_build?: string };
        Returns: boolean;
      };
      clear_error_events: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      admin_login_failed: {
        Args: { p_key: string };
        Returns: boolean;
      };
      admin_login_locked: {
        Args: { p_key: string };
        Returns: boolean;
      };
      admin_login_clear: {
        Args: { p_key: string };
        Returns: undefined;
      };
    };
    Enums: {
      stage_mode: "LOBBY_QR" | "PITCHING" | "VOTING_LOCKED" | "LEADERBOARD_SUSPENSE" | "LEADERBOARD_REVEAL";
      investment_scope: "ACTIVE_ONLY" | "ALL_STARTUPS";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

/* ─────────────────────────── Yardımcı tipler ─────────────────────────── */

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
export type RpcArgs<T extends keyof PublicSchema["Functions"]> = PublicSchema["Functions"][T]["Args"];
export type RpcRow<T extends keyof PublicSchema["Functions"]> =
  PublicSchema["Functions"][T]["Returns"] extends (infer R)[] ? R : PublicSchema["Functions"][T]["Returns"];

/* ─────────────────────────── Alan (domain) tipleri ─────────────────────────── */

export type Startup = Tables<"startups">;
export type EventConfig = Tables<"event_config">;
export type Investment = Tables<"investments">;
export type StageMode = Enums<"stage_mode">;
export type InvestmentScope = Enums<"investment_scope">;

/** İstemciye gönderilebilen yatırımcı görünümü — parmak izi ASLA dahil edilmez. */
export type InvestorPublic = Pick<Tables<"investors">, "id" | "nickname" | "remaining_budget" | "total_invested" | "is_banned">;

/** Admin moderasyon listesi satırı — parmak izi YOK. */
export type InvestorAdminRow = Pick<
  Tables<"investors">,
  "id" | "nickname" | "remaining_budget" | "total_invested" | "is_banned" | "created_at"
>;

export const STAGE_MODES = [
  "LOBBY_QR",
  "PITCHING",
  "VOTING_LOCKED",
  "LEADERBOARD_SUSPENSE",
  "LEADERBOARD_REVEAL",
] as const satisfies readonly StageMode[];

export const INVESTMENT_SCOPES = ["ACTIVE_ONLY", "ALL_STARTUPS"] as const satisfies readonly InvestmentScope[];

/** execute_investment RPC'sinin bu modlarda yatırım kabul ettiği — SQL ile aynı kural. */
export const INVESTABLE_MODES: readonly StageMode[] = ["LOBBY_QR", "PITCHING"];

/** RPC'lerin `raise exception` ile fırlattığı iş kuralı hata kodları. */
export const RPC_ERROR_CODES = [
  "INVALID_FINGERPRINT",
  "INVALID_AMOUNT",
  "VOTING_CLOSED",
  "STARTUP_NOT_ACTIVE",
  "STARTUP_NOT_FOUND",
  "INVESTOR_NOT_FOUND",
  "INSUFFICIENT_FUNDS",
  "RATE_LIMITED",
  "INVALID_ORDER",
  "INVESTOR_BANNED",
  "INVALID_NICKNAME",
  "REGISTRATION_CLOSED",
  "STARTUP_HAS_INVESTMENTS",
  "INVALID_REQUEST",
] as const;
export type RpcErrorCode = (typeof RPC_ERROR_CODES)[number];

export interface RecentJoin {
  nickname: string;
  joined_at: string;
}

export interface Awards {
  whale: { nickname: string; amount: number; startup_id: string } | null;
  fastest_finger: { nickname: string; count: number } | null;
  most_generous: { nickname: string; amount: number } | null;
  crowd_favorite: { startup_id: string; backers: number } | null;
}
