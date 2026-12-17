/**
 * Tipos de la base de datos de Samurai Rolls.
 * GENERADO por supabase/tests/gen-types.mjs a partir de supabase/migrations.
 * No editar a mano: ejecutar `npm run gen:types` tras cambiar una migración.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: { PostgrestVersion: "12" };
  public: {
    Tables: {
      audit_log: {
        Row: {
          id: number;
          table_name: string;
          record_id: string | null;
          action: string;
          old_data: Json | null;
          new_data: Json | null;
          actor_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          table_name: string;
          record_id?: string | null;
          action: string;
          old_data?: Json | null;
          new_data?: Json | null;
          actor_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          table_name?: string;
          record_id?: string | null;
          action?: string;
          old_data?: Json | null;
          new_data?: Json | null;
          actor_id?: string | null;
          created_at?: string;
        };
        Relationships: [
        ];
      };
      banners: {
        Row: {
          id: string;
          placement: Database["public"]["Enums"]["banner_placement"];
          title: string;
          subtitle: string;
          cta_label: string;
          cta_href: string;
          image_id: string;
          is_active: boolean;
          sort_order: number;
          starts_at: string | null;
          ends_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          placement: Database["public"]["Enums"]["banner_placement"];
          title?: string;
          subtitle?: string;
          cta_label?: string;
          cta_href?: string;
          image_id: string;
          is_active?: boolean;
          sort_order?: number;
          starts_at?: string | null;
          ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          placement?: Database["public"]["Enums"]["banner_placement"];
          title?: string;
          subtitle?: string;
          cta_label?: string;
          cta_href?: string;
          image_id?: string;
          is_active?: boolean;
          sort_order?: number;
          starts_at?: string | null;
          ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "banners_image_id_fkey";
            columns: ["image_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          image_id: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          description?: string;
          image_id?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          description?: string;
          image_id?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_image_id_fkey";
            columns: ["image_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
        ];
      };
      combo_components: {
        Row: {
          combo_id: string;
          item_id: string;
          quantity: number;
        };
        Insert: {
          combo_id: string;
          item_id: string;
          quantity?: number;
        };
        Update: {
          combo_id?: string;
          item_id?: string;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: "combo_components_combo_id_fkey";
            columns: ["combo_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "combo_components_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_addresses: {
        Row: {
          id: string;
          customer_id: string;
          label: string;
          address_line: string;
          reference: string;
          zone_id: string | null;
          is_default: boolean;
          created_at: string;
          updated_at: string;
          lat: number | null;
          lng: number | null;
        };
        Insert: {
          id?: string;
          customer_id: string;
          label?: string;
          address_line: string;
          reference?: string;
          zone_id?: string | null;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
          lat?: number | null;
          lng?: number | null;
        };
        Update: {
          id?: string;
          customer_id?: string;
          label?: string;
          address_line?: string;
          reference?: string;
          zone_id?: string | null;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
          lat?: number | null;
          lng?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_addresses_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          id: string;
          full_name: string;
          phone: string;
          email: string;
          user_id: string | null;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          full_name: string;
          phone: string;
          email?: string;
          user_id?: string | null;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          phone?: string;
          email?: string;
          user_id?: string | null;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      deliveries: {
        Row: {
          id: string;
          order_id: string;
          driver_id: string | null;
          zone_id: string | null;
          status: Database["public"]["Enums"]["delivery_status"];
          fee_charged_cents: number;
          fee_currency: Database["public"]["Enums"]["currency_code"];
          driver_pay_cents: number | null;
          driver_pay_currency: Database["public"]["Enums"]["currency_code"] | null;
          assigned_at: string | null;
          picked_up_at: string | null;
          delivered_at: string | null;
          failure_reason: string | null;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          driver_id?: string | null;
          zone_id?: string | null;
          status?: Database["public"]["Enums"]["delivery_status"];
          fee_charged_cents: number;
          fee_currency: Database["public"]["Enums"]["currency_code"];
          driver_pay_cents?: number | null;
          driver_pay_currency?: Database["public"]["Enums"]["currency_code"] | null;
          assigned_at?: string | null;
          picked_up_at?: string | null;
          delivered_at?: string | null;
          failure_reason?: string | null;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          driver_id?: string | null;
          zone_id?: string | null;
          status?: Database["public"]["Enums"]["delivery_status"];
          fee_charged_cents?: number;
          fee_currency?: Database["public"]["Enums"]["currency_code"];
          driver_pay_cents?: number | null;
          driver_pay_currency?: Database["public"]["Enums"]["currency_code"] | null;
          assigned_at?: string | null;
          picked_up_at?: string | null;
          delivered_at?: string | null;
          failure_reason?: string | null;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deliveries_driver_id_fkey";
            columns: ["driver_id"];
            isOneToOne: false;
            referencedRelation: "drivers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_config: {
        Row: {
          id: number;
          origin_name: string;
          origin_address: string;
          origin_lat: number;
          origin_lng: number;
          origin_place_id: string | null;
          origin_active: boolean;
          provider: Database["public"]["Enums"]["delivery_provider"];
          max_distance_km: number | null;
          quote_ttl_minutes: number;
          route_cache_hours: number;
          fallback_policy: Database["public"]["Enums"]["delivery_fallback_policy"];
          rounding_step_usd_cents: number;
          daily_route_cap: number;
          tariff_version: number;
          engine_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          origin_name: string;
          origin_address?: string;
          origin_lat: number;
          origin_lng: number;
          origin_place_id?: string | null;
          origin_active?: boolean;
          provider?: Database["public"]["Enums"]["delivery_provider"];
          max_distance_km?: number | null;
          quote_ttl_minutes?: number;
          route_cache_hours?: number;
          fallback_policy?: Database["public"]["Enums"]["delivery_fallback_policy"];
          rounding_step_usd_cents?: number;
          daily_route_cap?: number;
          tariff_version?: number;
          engine_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          origin_name?: string;
          origin_address?: string;
          origin_lat?: number;
          origin_lng?: number;
          origin_place_id?: string | null;
          origin_active?: boolean;
          provider?: Database["public"]["Enums"]["delivery_provider"];
          max_distance_km?: number | null;
          quote_ttl_minutes?: number;
          route_cache_hours?: number;
          fallback_policy?: Database["public"]["Enums"]["delivery_fallback_policy"];
          rounding_step_usd_cents?: number;
          daily_route_cap?: number;
          tariff_version?: number;
          engine_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      delivery_provider_calls: {
        Row: {
          id: number;
          provider: Database["public"]["Enums"]["delivery_provider"];
          kind: Database["public"]["Enums"]["delivery_call_kind"];
          status: string;
          latency_ms: number | null;
          quote_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          provider: Database["public"]["Enums"]["delivery_provider"];
          kind: Database["public"]["Enums"]["delivery_call_kind"];
          status: string;
          latency_ms?: number | null;
          quote_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          provider?: Database["public"]["Enums"]["delivery_provider"];
          kind?: Database["public"]["Enums"]["delivery_call_kind"];
          status?: string;
          latency_ms?: number | null;
          quote_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_provider_calls_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "delivery_quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_quotes: {
        Row: {
          id: string;
          status: Database["public"]["Enums"]["delivery_quote_status"];
          dest_lat: number;
          dest_lng: number;
          address_text: string;
          zone_id: string | null;
          distance_m: number | null;
          provider: Database["public"]["Enums"]["delivery_provider"] | null;
          fee_usd_cents: number | null;
          breakdown: Json;
          visitor_hash: string | null;
          tariff_version: number;
          created_at: string;
          expires_at: string;
          used_by_order_id: string | null;
          used_at: string | null;
        };
        Insert: {
          id?: string;
          status: Database["public"]["Enums"]["delivery_quote_status"];
          dest_lat: number;
          dest_lng: number;
          address_text?: string;
          zone_id?: string | null;
          distance_m?: number | null;
          provider?: Database["public"]["Enums"]["delivery_provider"] | null;
          fee_usd_cents?: number | null;
          breakdown?: Json;
          visitor_hash?: string | null;
          tariff_version: number;
          created_at?: string;
          expires_at: string;
          used_by_order_id?: string | null;
          used_at?: string | null;
        };
        Update: {
          id?: string;
          status?: Database["public"]["Enums"]["delivery_quote_status"];
          dest_lat?: number;
          dest_lng?: number;
          address_text?: string;
          zone_id?: string | null;
          distance_m?: number | null;
          provider?: Database["public"]["Enums"]["delivery_provider"] | null;
          fee_usd_cents?: number | null;
          breakdown?: Json;
          visitor_hash?: string | null;
          tariff_version?: number;
          created_at?: string;
          expires_at?: string;
          used_by_order_id?: string | null;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_quotes_used_by_order_id_fkey";
            columns: ["used_by_order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_quotes_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_surcharges: {
        Row: {
          id: string;
          name: string;
          amount_usd_cents: number;
          days: number[];
          starts_at: unknown | null;
          ends_at: unknown | null;
          zone_id: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          amount_usd_cents: number;
          days?: number[];
          starts_at?: unknown | null;
          ends_at?: unknown | null;
          zone_id?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          amount_usd_cents?: number;
          days?: number[];
          starts_at?: unknown | null;
          ends_at?: unknown | null;
          zone_id?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_surcharges_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_zones: {
        Row: {
          id: string;
          name: string;
          description: string;
          fee_usd_cents: number | null;
          fee_ves_cents: number | null;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
          pricing_mode: Database["public"]["Enums"]["delivery_pricing_mode"];
          priority: number;
          area: Json | null;
          min_lat: number | null;
          max_lat: number | null;
          min_lng: number | null;
          max_lng: number | null;
          base_usd_cents: number | null;
          per_km_usd_cents: number | null;
          surcharge_usd_cents: number | null;
          min_fee_usd_cents: number | null;
          max_fee_usd_cents: number | null;
          max_distance_km: number | null;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          fee_usd_cents?: number | null;
          fee_ves_cents?: number | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          pricing_mode?: Database["public"]["Enums"]["delivery_pricing_mode"];
          priority?: number;
          area?: Json | null;
          min_lat?: number | null;
          max_lat?: number | null;
          min_lng?: number | null;
          max_lng?: number | null;
          base_usd_cents?: number | null;
          per_km_usd_cents?: number | null;
          surcharge_usd_cents?: number | null;
          min_fee_usd_cents?: number | null;
          max_fee_usd_cents?: number | null;
          max_distance_km?: number | null;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          fee_usd_cents?: number | null;
          fee_ves_cents?: number | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          pricing_mode?: Database["public"]["Enums"]["delivery_pricing_mode"];
          priority?: number;
          area?: Json | null;
          min_lat?: number | null;
          max_lat?: number | null;
          min_lng?: number | null;
          max_lng?: number | null;
          base_usd_cents?: number | null;
          per_km_usd_cents?: number | null;
          surcharge_usd_cents?: number | null;
          min_fee_usd_cents?: number | null;
          max_fee_usd_cents?: number | null;
          max_distance_km?: number | null;
        };
        Relationships: [
        ];
      };
      driver_settlement_items: {
        Row: {
          settlement_id: string;
          delivery_id: string;
          order_number: string;
          fee_charged_cents: number;
          fee_currency: Database["public"]["Enums"]["currency_code"];
          driver_pay_cents: number;
        };
        Insert: {
          settlement_id: string;
          delivery_id: string;
          order_number: string;
          fee_charged_cents: number;
          fee_currency: Database["public"]["Enums"]["currency_code"];
          driver_pay_cents: number;
        };
        Update: {
          settlement_id?: string;
          delivery_id?: string;
          order_number?: string;
          fee_charged_cents?: number;
          fee_currency?: Database["public"]["Enums"]["currency_code"];
          driver_pay_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "driver_settlement_items_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: true;
            referencedRelation: "deliveries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "driver_settlement_items_settlement_id_fkey";
            columns: ["settlement_id"];
            isOneToOne: false;
            referencedRelation: "driver_settlements";
            referencedColumns: ["id"];
          },
        ];
      };
      driver_settlements: {
        Row: {
          id: string;
          driver_id: string;
          settlement_date: string;
          currency: Database["public"]["Enums"]["currency_code"];
          deliveries_count: number;
          fees_charged_cents: number;
          driver_pay_cents: number;
          amount_paid_cents: number;
          balance_cents: number | null;
          status: Database["public"]["Enums"]["settlement_status"];
          notes: string;
          created_by: string | null;
          closed_by: string | null;
          closed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          driver_id: string;
          settlement_date: string;
          currency: Database["public"]["Enums"]["currency_code"];
          deliveries_count?: number;
          fees_charged_cents?: number;
          driver_pay_cents?: number;
          amount_paid_cents?: number;
          balance_cents?: never;
          status?: Database["public"]["Enums"]["settlement_status"];
          notes?: string;
          created_by?: string | null;
          closed_by?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          driver_id?: string;
          settlement_date?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          deliveries_count?: number;
          fees_charged_cents?: number;
          driver_pay_cents?: number;
          amount_paid_cents?: number;
          balance_cents?: never;
          status?: Database["public"]["Enums"]["settlement_status"];
          notes?: string;
          created_by?: string | null;
          closed_by?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "driver_settlements_driver_id_fkey";
            columns: ["driver_id"];
            isOneToOne: false;
            referencedRelation: "drivers";
            referencedColumns: ["id"];
          },
        ];
      };
      drivers: {
        Row: {
          id: string;
          profile_id: string | null;
          full_name: string;
          phone: string;
          vehicle: string;
          is_active: boolean;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id?: string | null;
          full_name: string;
          phone?: string;
          vehicle?: string;
          is_active?: boolean;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string | null;
          full_name?: string;
          phone?: string;
          vehicle?: string;
          is_active?: boolean;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "drivers_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exchange_rates: {
        Row: {
          id: number;
          ves_per_usd: number;
          effective_at: string;
          source: string;
          notes: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          ves_per_usd: number;
          effective_at?: string;
          source?: string;
          notes?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          ves_per_usd?: number;
          effective_at?: string;
          source?: string;
          notes?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
        ];
      };
      expenses: {
        Row: {
          id: string;
          expense_date: string;
          category: string;
          description: string;
          amount_cents: number;
          currency: Database["public"]["Enums"]["currency_code"];
          paid_with: string;
          is_void: boolean;
          void_reason: string | null;
          recorded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          expense_date?: string;
          category: string;
          description?: string;
          amount_cents: number;
          currency: Database["public"]["Enums"]["currency_code"];
          paid_with?: string;
          is_void?: boolean;
          void_reason?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          expense_date?: string;
          category?: string;
          description?: string;
          amount_cents?: number;
          currency?: Database["public"]["Enums"]["currency_code"];
          paid_with?: string;
          is_void?: boolean;
          void_reason?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      media_assets: {
        Row: {
          id: string;
          folder: Database["public"]["Enums"]["media_folder"];
          storage_path: string;
          mime_type: string;
          size_bytes: number;
          width: number;
          height: number;
          alt_text: string;
          original_filename: string;
          uploaded_by: string | null;
          created_at: string;
          updated_at: string;
          bucket: string;
        };
        Insert: {
          id?: string;
          folder: Database["public"]["Enums"]["media_folder"];
          storage_path: string;
          mime_type: string;
          size_bytes: number;
          width: number;
          height: number;
          alt_text?: string;
          original_filename?: string;
          uploaded_by?: string | null;
          created_at?: string;
          updated_at?: string;
          bucket?: string;
        };
        Update: {
          id?: string;
          folder?: Database["public"]["Enums"]["media_folder"];
          storage_path?: string;
          mime_type?: string;
          size_bytes?: number;
          width?: number;
          height?: number;
          alt_text?: string;
          original_filename?: string;
          uploaded_by?: string | null;
          created_at?: string;
          updated_at?: string;
          bucket?: string;
        };
        Relationships: [
        ];
      };
      order_events: {
        Row: {
          id: number;
          order_id: string;
          event_type: string;
          from_status: Database["public"]["Enums"]["order_status"] | null;
          to_status: Database["public"]["Enums"]["order_status"] | null;
          details: Json;
          actor_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          order_id: string;
          event_type: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          to_status?: Database["public"]["Enums"]["order_status"] | null;
          details?: Json;
          actor_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          order_id?: string;
          event_type?: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          to_status?: Database["public"]["Enums"]["order_status"] | null;
          details?: Json;
          actor_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          id: number;
          order_id: string;
          product_id: string | null;
          product_name: string;
          product_kind: Database["public"]["Enums"]["product_kind"];
          unit_price_cents: number;
          options: Json;
          options_price_cents: number;
          quantity: number;
          line_total_cents: number;
          notes: string;
        };
        Insert: {
          id?: never;
          order_id: string;
          product_id?: string | null;
          product_name: string;
          product_kind?: Database["public"]["Enums"]["product_kind"];
          unit_price_cents: number;
          options?: Json;
          options_price_cents?: number;
          quantity: number;
          line_total_cents: number;
          notes?: string;
        };
        Update: {
          id?: never;
          order_id?: string;
          product_id?: string | null;
          product_name?: string;
          product_kind?: Database["public"]["Enums"]["product_kind"];
          unit_price_cents?: number;
          options?: Json;
          options_price_cents?: number;
          quantity?: number;
          line_total_cents?: number;
          notes?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      order_notifications: {
        Row: {
          id: number;
          order_id: string;
          kind: string;
          channel: string;
          status: string;
          error: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: never;
          order_id: string;
          kind: string;
          channel: string;
          status?: string;
          error?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: never;
          order_id?: string;
          kind?: string;
          channel?: string;
          status?: string;
          error?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_notifications_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          id: string;
          order_number: string;
          public_token: string;
          client_request_id: string | null;
          customer_id: string;
          customer_name: string;
          customer_phone: string;
          customer_email: string;
          fulfillment: Database["public"]["Enums"]["fulfillment_type"];
          delivery_zone_id: string | null;
          delivery_zone_name: string;
          delivery_address: string;
          delivery_reference: string;
          currency: Database["public"]["Enums"]["currency_code"];
          exchange_rate_ves_per_usd: number | null;
          subtotal_cents: number;
          discount_cents: number;
          delivery_fee_cents: number;
          total_cents: number;
          delivery_fee_pending: boolean;
          payment_method_id: string | null;
          status: Database["public"]["Enums"]["order_status"];
          customer_notes: string;
          staff_notes: string;
          confirmed_at: string | null;
          ready_at: string | null;
          delivered_at: string | null;
          cancelled_at: string | null;
          cancel_reason: string | null;
          created_at: string;
          updated_at: string;
          delivery_quote_id: string | null;
          delivery_fee_breakdown: Json;
          delivery_lat: number | null;
          delivery_lng: number | null;
          delivery_fee_source: Database["public"]["Enums"]["delivery_fee_source"] | null;
        };
        Insert: {
          id?: string;
          order_number?: string;
          public_token?: string;
          client_request_id?: string | null;
          customer_id: string;
          customer_name: string;
          customer_phone: string;
          customer_email?: string;
          fulfillment: Database["public"]["Enums"]["fulfillment_type"];
          delivery_zone_id?: string | null;
          delivery_zone_name?: string;
          delivery_address?: string;
          delivery_reference?: string;
          currency: Database["public"]["Enums"]["currency_code"];
          exchange_rate_ves_per_usd?: number | null;
          subtotal_cents: number;
          discount_cents?: number;
          delivery_fee_cents?: number;
          total_cents: number;
          delivery_fee_pending?: boolean;
          payment_method_id?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          customer_notes?: string;
          staff_notes?: string;
          confirmed_at?: string | null;
          ready_at?: string | null;
          delivered_at?: string | null;
          cancelled_at?: string | null;
          cancel_reason?: string | null;
          created_at?: string;
          updated_at?: string;
          delivery_quote_id?: string | null;
          delivery_fee_breakdown?: Json;
          delivery_lat?: number | null;
          delivery_lng?: number | null;
          delivery_fee_source?: Database["public"]["Enums"]["delivery_fee_source"] | null;
        };
        Update: {
          id?: string;
          order_number?: string;
          public_token?: string;
          client_request_id?: string | null;
          customer_id?: string;
          customer_name?: string;
          customer_phone?: string;
          customer_email?: string;
          fulfillment?: Database["public"]["Enums"]["fulfillment_type"];
          delivery_zone_id?: string | null;
          delivery_zone_name?: string;
          delivery_address?: string;
          delivery_reference?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          exchange_rate_ves_per_usd?: number | null;
          subtotal_cents?: number;
          discount_cents?: number;
          delivery_fee_cents?: number;
          total_cents?: number;
          delivery_fee_pending?: boolean;
          payment_method_id?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          customer_notes?: string;
          staff_notes?: string;
          confirmed_at?: string | null;
          ready_at?: string | null;
          delivered_at?: string | null;
          cancelled_at?: string | null;
          cancel_reason?: string | null;
          created_at?: string;
          updated_at?: string;
          delivery_quote_id?: string | null;
          delivery_fee_breakdown?: Json;
          delivery_lat?: number | null;
          delivery_lng?: number | null;
          delivery_fee_source?: Database["public"]["Enums"]["delivery_fee_source"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_delivery_quote_id_fkey";
            columns: ["delivery_quote_id"];
            isOneToOne: true;
            referencedRelation: "delivery_quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_delivery_zone_id_fkey";
            columns: ["delivery_zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_payment_method_id_fkey";
            columns: ["payment_method_id"];
            isOneToOne: false;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_method_details: {
        Row: {
          method_id: string;
          details: Json;
          updated_at: string;
        };
        Insert: {
          method_id: string;
          details?: Json;
          updated_at?: string;
        };
        Update: {
          method_id?: string;
          details?: Json;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_method_details_method_id_fkey";
            columns: ["method_id"];
            isOneToOne: true;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_methods: {
        Row: {
          id: string;
          kind: Database["public"]["Enums"]["payment_method_kind"];
          display_name: string;
          customer_instructions: string;
          accepted_currencies: Database["public"]["Enums"]["currency_code"][];
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          kind: Database["public"]["Enums"]["payment_method_kind"];
          display_name: string;
          customer_instructions?: string;
          accepted_currencies: Database["public"]["Enums"]["currency_code"][];
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          kind?: Database["public"]["Enums"]["payment_method_kind"];
          display_name?: string;
          customer_instructions?: string;
          accepted_currencies?: Database["public"]["Enums"]["currency_code"][];
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      payments: {
        Row: {
          id: string;
          order_id: string;
          method_id: string | null;
          method_kind: Database["public"]["Enums"]["payment_method_kind"];
          amount_cents: number;
          currency: Database["public"]["Enums"]["currency_code"];
          reference: string;
          status: Database["public"]["Enums"]["payment_status"];
          customer_reported_at: string | null;
          customer_reference: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          refund_note: string | null;
          refunded_by: string | null;
          refunded_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          method_id?: string | null;
          method_kind: Database["public"]["Enums"]["payment_method_kind"];
          amount_cents: number;
          currency: Database["public"]["Enums"]["currency_code"];
          reference?: string;
          status?: Database["public"]["Enums"]["payment_status"];
          customer_reported_at?: string | null;
          customer_reference?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          refund_note?: string | null;
          refunded_by?: string | null;
          refunded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          method_id?: string | null;
          method_kind?: Database["public"]["Enums"]["payment_method_kind"];
          amount_cents?: number;
          currency?: Database["public"]["Enums"]["currency_code"];
          reference?: string;
          status?: Database["public"]["Enums"]["payment_status"];
          customer_reported_at?: string | null;
          customer_reference?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          refund_note?: string | null;
          refunded_by?: string | null;
          refunded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_method_id_fkey";
            columns: ["method_id"];
            isOneToOne: false;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      print_jobs: {
        Row: {
          id: string;
          job_type: Database["public"]["Enums"]["print_job_type"];
          order_id: string;
          idempotency_key: string;
          status: Database["public"]["Enums"]["print_job_status"];
          payload: Json;
          attempts: number;
          max_attempts: number;
          last_error: string | null;
          claimed_by: string | null;
          claimed_at: string | null;
          printed_at: string | null;
          is_reprint: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          job_type: Database["public"]["Enums"]["print_job_type"];
          order_id: string;
          idempotency_key: string;
          status?: Database["public"]["Enums"]["print_job_status"];
          payload: Json;
          attempts?: number;
          max_attempts?: number;
          last_error?: string | null;
          claimed_by?: string | null;
          claimed_at?: string | null;
          printed_at?: string | null;
          is_reprint?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          job_type?: Database["public"]["Enums"]["print_job_type"];
          order_id?: string;
          idempotency_key?: string;
          status?: Database["public"]["Enums"]["print_job_status"];
          payload?: Json;
          attempts?: number;
          max_attempts?: number;
          last_error?: string | null;
          claimed_by?: string | null;
          claimed_at?: string | null;
          printed_at?: string | null;
          is_reprint?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "print_jobs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      product_images: {
        Row: {
          product_id: string;
          media_id: string;
          sort_order: number;
          is_primary: boolean;
        };
        Insert: {
          product_id: string;
          media_id: string;
          sort_order?: number;
          is_primary?: boolean;
        };
        Update: {
          product_id?: string;
          media_id?: string;
          sort_order?: number;
          is_primary?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "product_images_media_id_fkey";
            columns: ["media_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_option_groups: {
        Row: {
          id: string;
          product_id: string;
          name: string;
          min_select: number;
          max_select: number;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          name: string;
          min_select?: number;
          max_select?: number;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          product_id?: string;
          name?: string;
          min_select?: number;
          max_select?: number;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_option_groups_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_options: {
        Row: {
          id: string;
          group_id: string;
          name: string;
          price_delta_usd_cents: number;
          price_delta_ves_cents: number | null;
          is_available: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          name: string;
          price_delta_usd_cents?: number;
          price_delta_ves_cents?: number | null;
          is_available?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          name?: string;
          price_delta_usd_cents?: number;
          price_delta_ves_cents?: number | null;
          is_available?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_options_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "product_option_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          id: string;
          slug: string;
          category_id: string;
          kind: Database["public"]["Enums"]["product_kind"];
          name: string;
          description: string;
          ingredients: string[];
          pieces: number | null;
          price_usd_cents: number | null;
          price_ves_cents: number | null;
          compare_usd_cents: number | null;
          compare_ves_cents: number | null;
          tags: string[];
          is_available: boolean;
          is_featured: boolean;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          category_id: string;
          kind?: Database["public"]["Enums"]["product_kind"];
          name: string;
          description?: string;
          ingredients?: string[];
          pieces?: number | null;
          price_usd_cents?: number | null;
          price_ves_cents?: number | null;
          compare_usd_cents?: number | null;
          compare_ves_cents?: number | null;
          tags?: string[];
          is_available?: boolean;
          is_featured?: boolean;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          category_id?: string;
          kind?: Database["public"]["Enums"]["product_kind"];
          name?: string;
          description?: string;
          ingredients?: string[];
          pieces?: number | null;
          price_usd_cents?: number | null;
          price_ves_cents?: number | null;
          compare_usd_cents?: number | null;
          compare_ves_cents?: number | null;
          tags?: string[];
          is_available?: boolean;
          is_featured?: boolean;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          phone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          phone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          phone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      promotion_products: {
        Row: {
          promotion_id: string;
          product_id: string;
          sort_order: number;
        };
        Insert: {
          promotion_id: string;
          product_id: string;
          sort_order?: number;
        };
        Update: {
          promotion_id?: string;
          product_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "promotion_products_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promotion_products_promotion_id_fkey";
            columns: ["promotion_id"];
            isOneToOne: false;
            referencedRelation: "promotions";
            referencedColumns: ["id"];
          },
        ];
      };
      promotions: {
        Row: {
          id: string;
          slug: string;
          title: string;
          description: string;
          image_id: string | null;
          starts_at: string;
          ends_at: string | null;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          description?: string;
          image_id?: string | null;
          starts_at?: string;
          ends_at?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          description?: string;
          image_id?: string | null;
          starts_at?: string;
          ends_at?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "promotions_image_id_fkey";
            columns: ["image_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
        ];
      };
      store_settings: {
        Row: {
          id: boolean;
          business_name: string;
          tagline: string;
          description: string;
          whatsapp: string;
          instagram: string;
          email: string;
          address_line: string;
          city: string;
          delivery_area: string;
          opening_hours: Json;
          hero_title: string;
          hero_subtitle: string;
          logo_id: string | null;
          favicon_id: string | null;
          hero_image_id: string | null;
          brand_image_id: string | null;
          contact_confirmed_at: string | null;
          updated_at: string;
          enabled_currencies: Database["public"]["Enums"]["currency_code"][];
          default_currency: Database["public"]["Enums"]["currency_code"];
          delivery_enabled: boolean;
          pickup_enabled: boolean;
          pickup_address: string;
          pickup_instructions: string;
          ves_price_policy: string;
          timezone: string;
          orders_enabled: boolean;
        };
        Insert: {
          id?: boolean;
          business_name?: string;
          tagline?: string;
          description?: string;
          whatsapp?: string;
          instagram?: string;
          email?: string;
          address_line?: string;
          city?: string;
          delivery_area?: string;
          opening_hours?: Json;
          hero_title?: string;
          hero_subtitle?: string;
          logo_id?: string | null;
          favicon_id?: string | null;
          hero_image_id?: string | null;
          brand_image_id?: string | null;
          contact_confirmed_at?: string | null;
          updated_at?: string;
          enabled_currencies?: Database["public"]["Enums"]["currency_code"][];
          default_currency?: Database["public"]["Enums"]["currency_code"];
          delivery_enabled?: boolean;
          pickup_enabled?: boolean;
          pickup_address?: string;
          pickup_instructions?: string;
          ves_price_policy?: string;
          timezone?: string;
          orders_enabled?: boolean;
        };
        Update: {
          id?: boolean;
          business_name?: string;
          tagline?: string;
          description?: string;
          whatsapp?: string;
          instagram?: string;
          email?: string;
          address_line?: string;
          city?: string;
          delivery_area?: string;
          opening_hours?: Json;
          hero_title?: string;
          hero_subtitle?: string;
          logo_id?: string | null;
          favicon_id?: string | null;
          hero_image_id?: string | null;
          brand_image_id?: string | null;
          contact_confirmed_at?: string | null;
          updated_at?: string;
          enabled_currencies?: Database["public"]["Enums"]["currency_code"][];
          default_currency?: Database["public"]["Enums"]["currency_code"];
          delivery_enabled?: boolean;
          pickup_enabled?: boolean;
          pickup_address?: string;
          pickup_instructions?: string;
          ves_price_policy?: string;
          timezone?: string;
          orders_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "store_settings_brand_image_id_fkey";
            columns: ["brand_image_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_settings_favicon_id_fkey";
            columns: ["favicon_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_settings_hero_image_id_fkey";
            columns: ["hero_image_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_settings_logo_id_fkey";
            columns: ["logo_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          user_id: string;
          role: Database["public"]["Enums"]["staff_role"];
          granted_by: string | null;
          granted_at: string;
        };
        Insert: {
          user_id: string;
          role: Database["public"]["Enums"]["staff_role"];
          granted_by?: string | null;
          granted_at?: string;
        };
        Update: {
          user_id?: string;
          role?: Database["public"]["Enums"]["staff_role"];
          granted_by?: string | null;
          granted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      media_usage: {
        Row: {
          media_id: string | null;
          usage_count: number | null;
          used_in: string[] | null;
        };
        Relationships: [
        ];
      };
    };
    Functions: {
      approve_payment: {
        Args: { p_payment_id: string };
        Returns: Json;
      };
      assign_delivery: {
        Args: { p_delivery_id: string; p_driver_id: string; p_driver_pay_cents?: number; p_driver_pay_currency?: Database["public"]["Enums"]["currency_code"] };
        Returns: undefined;
      };
      bootstrap_first_admin: {
        Args: { p_user_id: string; p_full_name: string };
        Returns: undefined;
      };
      claim_print_jobs: {
        Args: { p_worker: string; p_limit?: number };
        Returns: Database["public"]["Tables"]["print_jobs"]["Row"][];
      };
      close_driver_settlement: {
        Args: { p_settlement_id: string; p_amount_paid_cents: number; p_notes?: string };
        Returns: undefined;
      };
      complete_print_job: {
        Args: { p_job_id: string; p_worker: string };
        Returns: undefined;
      };
      create_driver_settlement: {
        Args: { p_driver_id: string; p_date: string; p_currency: Database["public"]["Enums"]["currency_code"] };
        Returns: string;
      };
      create_order: {
        Args: { p_order: Json };
        Returns: Json;
      };
      create_payment_for_order: {
        Args: { p_order_id: string; p_method_id: string; p_reference?: string };
        Returns: string;
      };
      current_driver_id: {
        Args: never;
        Returns: string;
      };
      current_exchange_rate: {
        Args: never;
        Returns: number;
      };
      current_staff_role: {
        Args: never;
        Returns: Database["public"]["Enums"]["staff_role"];
      };
      driver_update_delivery: {
        Args: { p_delivery_id: string; p_status: Database["public"]["Enums"]["delivery_status"]; p_note?: string };
        Returns: undefined;
      };
      fail_print_job: {
        Args: { p_job_id: string; p_worker: string; p_error: string };
        Returns: undefined;
      };
      get_order_payment_instructions: {
        Args: { p_order_number: string; p_token: string };
        Returns: Json;
      };
      get_order_status: {
        Args: { p_order_number: string; p_token: string };
        Returns: Json;
      };
      has_any_admin: {
        Args: never;
        Returns: boolean;
      };
      has_role: {
        Args: { roles: Database["public"]["Enums"]["staff_role"][] };
        Returns: boolean;
      };
      is_admin: {
        Args: never;
        Returns: boolean;
      };
      is_staff: {
        Args: never;
        Returns: boolean;
      };
      my_roles: {
        Args: never;
        Returns: Database["public"]["Enums"]["staff_role"][];
      };
      order_print_payload: {
        Args: { p_order_id: string; p_type: Database["public"]["Enums"]["print_job_type"] };
        Returns: Json;
      };
      order_transition_allowed: {
        Args: { p_from: Database["public"]["Enums"]["order_status"]; p_to: Database["public"]["Enums"]["order_status"]; p_fulfillment: Database["public"]["Enums"]["fulfillment_type"] };
        Returns: boolean;
      };
      purge_delivery_quotes: {
        Args: { p_older_than?: unknown };
        Returns: number;
      };
      record_refund: {
        Args: { p_payment_id: string; p_note: string };
        Returns: undefined;
      };
      reject_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: undefined;
      };
      report_payment: {
        Args: { p_order_number: string; p_token: string; p_reference: string };
        Returns: undefined;
      };
      reprint_order_ticket: {
        Args: { p_order_id: string; p_type: Database["public"]["Enums"]["print_job_type"] };
        Returns: string;
      };
      require_role: {
        Args: { p_roles: Database["public"]["Enums"]["staff_role"][] };
        Returns: undefined;
      };
      retry_print_job: {
        Args: { p_job_id: string };
        Returns: undefined;
      };
      set_order_adjustments: {
        Args: { p_order_id: string; p_discount_cents: number; p_delivery_fee_cents: number } | { p_order_id: string; p_discount_cents: number; p_delivery_fee_cents: number; p_reason: string };
        Returns: undefined;
      };
      set_order_status: {
        Args: { p_order_id: string; p_status: Database["public"]["Enums"]["order_status"]; p_reason?: string };
        Returns: undefined;
      };
      start_payment_review: {
        Args: { p_payment_id: string; p_reference?: string };
        Returns: undefined;
      };
    };
    Enums: {
      banner_placement: "home_promo" | "editorial";
      currency_code: "USD" | "VES";
      delivery_call_kind: "route" | "geocode";
      delivery_fallback_policy: "manual" | "block";
      delivery_fee_source: "engine" | "zone_fixed" | "manual";
      delivery_pricing_mode: "free" | "distance" | "fixed";
      delivery_provider: "google" | "mapbox";
      delivery_quote_status: "verified" | "free" | "out_of_coverage" | "unverified" | "rejected";
      delivery_status: "unassigned" | "assigned" | "picked_up" | "delivered" | "failed";
      fulfillment_type: "delivery" | "pickup";
      media_folder: "brand-assets" | "product-images" | "category-images" | "promotional-banners" | "homepage-media";
      order_status: "pending_payment" | "confirmed" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled";
      payment_method_kind: "pago_movil" | "bank_transfer" | "binance";
      payment_status: "pending" | "under_review" | "approved" | "rejected" | "refund_recorded";
      print_job_status: "pending" | "processing" | "completed" | "failed";
      print_job_type: "kitchen_ticket" | "sale_receipt";
      product_kind: "item" | "combo";
      settlement_status: "open" | "closed";
      staff_role: "admin" | "cashier" | "kitchen" | "driver";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
