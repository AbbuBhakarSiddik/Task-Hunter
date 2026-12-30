export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          timezone: string;
          target_pct: number;
          leaderboard_opt_in: boolean;
          onboarded: boolean;
          current_week_streak: number;
          best_week_streak: number;
          current_day_streak: number;
          best_day_streak: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          timezone?: string;
          target_pct?: number;
          leaderboard_opt_in?: boolean;
          onboarded?: boolean;
        };
        Update: {
          display_name?: string;
          timezone?: string;
          target_pct?: number;
          leaderboard_opt_in?: boolean;
          onboarded?: boolean;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          user_id: string;
          task_date: string;
          title: string;
          is_completed: boolean;
          completed_at: string | null;
          copied_from_task_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          task_date: string;
          title: string;
          is_completed?: boolean;
          completed_at?: string | null;
          copied_from_task_id?: string | null;
        };
        Update: {
          title?: string;
          is_completed?: boolean;
        };
        Relationships: [];
      };
      daily_stats: {
        Row: {
          id: string;
          user_id: string;
          date: string;
          week_start: string;
          planned_count: number;
          completed_count: number;
          target_pct: number;
          completion_ratio: number;
          is_successful: boolean;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      weekly_stats: {
        Row: {
          id: string;
          user_id: string;
          week_start: string;
          planned_count: number;
          completed_count: number;
          successful_days: number;
          completion_ratio: number;
          is_consistent: boolean;
          score: number;
          rank: number | null;
          percentile: number | null;
          week_streak_at_close: number | null;
          is_finalized: boolean;
          finalized_at: string | null;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      badges: {
        Row: {
          id: string;
          code: string;
          name: string;
          description: string;
          required_weeks: number;
          sort_order: number;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      user_badges: {
        Row: {
          id: string;
          user_id: string;
          badge_id: string;
          achieved_week_start: string;
          earned_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: {
      weekly_leaderboard_view: {
        Row: {
          week_start: string;
          rank: number;
          display_name: string;
          score: number;
          successful_days: number;
          streak: number;
          top_badge_code: string | null;
          top_badge_name: string | null;
          is_finalized: boolean;
          is_current_user: boolean;
          active_user_count: number;
          percentile: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_my_week_standing: {
        Args: { p_week_start: string };
        Returns: {
          week_start: string;
          leaderboard_opt_in: boolean;
          rank: number | null;
          display_name: string;
          score: number;
          successful_days: number;
          streak: number;
          top_badge_code: string | null;
          top_badge_name: string | null;
          is_finalized: boolean;
          active_user_count: number;
          percentile: number | null;
        }[];
      };
      finalize_closed_weeks: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      finalize_week: {
        Args: { p_week_start: string };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Task = Database["public"]["Tables"]["tasks"]["Row"];
export type DailyStat = Database["public"]["Tables"]["daily_stats"]["Row"];
export type WeeklyStat = Database["public"]["Tables"]["weekly_stats"]["Row"];
export type Badge = Database["public"]["Tables"]["badges"]["Row"];
export type UserBadge = Database["public"]["Tables"]["user_badges"]["Row"];
export type LeaderboardRow = Database["public"]["Views"]["weekly_leaderboard_view"]["Row"];
