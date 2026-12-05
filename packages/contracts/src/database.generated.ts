// Owner: Anjali (P1 / Supabase-generated database types)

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
      batches: {
        Row: {
          batch_no: string;
          expiry_date: string;
          id: string;
          medicine_id: string;
          mrp: number;
          purchase_price: number;
          selling_price: number;
          store_id: string;
          effective_price: number | null;
        };
        ComputedFields: "effective_price";
        Insert: {
          batch_no: string;
          expiry_date: string;
          id?: string;
          medicine_id: string;
          mrp: number;
          purchase_price: number;
          selling_price: number;
          store_id: string;
        };
        Update: {
          batch_no?: string;
          expiry_date?: string;
          id?: string;
          medicine_id?: string;
          mrp?: number;
          purchase_price?: number;
          selling_price?: number;
          store_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "batches_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: false;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      deals: {
        Row: {
          category: string | null;
          discount_pct: number;
          id: string;
          medicine_id: string | null;
          store_id: string;
          type: string;
          valid_from: string;
          valid_to: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          discount_pct: number;
          id?: string;
          medicine_id?: string | null;
          store_id: string;
          type?: string;
          valid_from: string;
          valid_to: string;
        };
        Update: {
          category?: string | null;
          discount_pct?: number;
          id?: string;
          medicine_id?: string | null;
          store_id?: string;
          type?: string;
          valid_from?: string;
          valid_to?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deals_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: false;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deals_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_items: {
        Row: {
          batch_id: string;
          gst_pct: number;
          id: string;
          invoice_id: string;
          line_total: number;
          medicine_id: string;
          qty: number;
          rate: number;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          gst_pct?: number;
          id?: string;
          invoice_id: string;
          line_total: number;
          medicine_id: string;
          qty: number;
          rate: number;
        };
        Update: {
          batch_id?: string;
          gst_pct?: number;
          id?: string;
          invoice_id?: string;
          line_total?: number;
          medicine_id?: string;
          qty?: number;
          rate?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_items_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_items_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: false;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          created_at: string;
          customer: Json | null;
          discount: number;
          gst_total: number;
          id: string;
          invoice_no: number;
          payment_mode: string;
          rx_details: Json | null;
          store_id: string;
          subtotal: number;
          total: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customer?: Json | null;
          discount?: number;
          gst_total?: number;
          id?: string;
          invoice_no?: never;
          payment_mode: string;
          rx_details?: Json | null;
          store_id: string;
          subtotal?: number;
          total?: number;
        };
        Update: {
          created_at?: string;
          customer?: Json | null;
          discount?: number;
          gst_total?: number;
          id?: string;
          invoice_no?: never;
          payment_mode?: string;
          rx_details?: Json | null;
          store_id?: string;
          subtotal?: number;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      medicine_info: {
        Row: {
          generated_at: string;
          medicine_id: string;
          model: string;
          precautions: NonNullable<Json>;
          reviewed: boolean;
          side_effects: NonNullable<Json>;
          source: string;
          uses: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          generated_at?: string;
          medicine_id: string;
          model: string;
          precautions?: NonNullable<Json>;
          reviewed?: boolean;
          side_effects?: NonNullable<Json>;
          source: string;
          uses?: NonNullable<Json>;
        };
        Update: {
          generated_at?: string;
          medicine_id?: string;
          model?: string;
          precautions?: NonNullable<Json>;
          reviewed?: boolean;
          side_effects?: NonNullable<Json>;
          source?: string;
          uses?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "medicine_info_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: true;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
        ];
      };
      medicines: {
        Row: {
          barcode: string | null;
          brand: string;
          category: string;
          composition: NonNullable<Json>;
          form: string;
          generic_name: string;
          id: string;
          image_url: string | null;
          is_jan_aushadhi: boolean;
          manufacturer: string;
          mrp: number;
          pack_size: string;
          rx_required: boolean;
          salt_key: string;
          schedule: string | null;
          search_tsv: unknown;
          strength: string;
        };
        ComputedFields: never;
        Insert: {
          barcode?: string | null;
          brand: string;
          category: string;
          composition: NonNullable<Json>;
          form: string;
          generic_name: string;
          id?: string;
          image_url?: string | null;
          is_jan_aushadhi?: boolean;
          manufacturer: string;
          mrp: number;
          pack_size: string;
          rx_required?: boolean;
          salt_key: string;
          schedule?: string | null;
          search_tsv?: never;
          strength: string;
        };
        Update: {
          barcode?: string | null;
          brand?: string;
          category?: string;
          composition?: NonNullable<Json>;
          form?: string;
          generic_name?: string;
          id?: string;
          image_url?: string | null;
          is_jan_aushadhi?: boolean;
          manufacturer?: string;
          mrp?: number;
          pack_size?: string;
          rx_required?: boolean;
          salt_key?: string;
          schedule?: string | null;
          search_tsv?: never;
          strength?: string;
        };
        Relationships: [];
      };
      reference_prices: {
        Row: {
          as_of: string;
          ceiling_price: number;
          id: string;
          salt_key: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          as_of: string;
          ceiling_price: number;
          id?: string;
          salt_key: string;
          source: string;
        };
        Update: {
          as_of?: string;
          ceiling_price?: number;
          id?: string;
          salt_key?: string;
          source?: string;
        };
        Relationships: [];
      };
      reservations: {
        Row: {
          contact: string;
          created_at: string;
          expires_at: string;
          id: string;
          medicine_id: string;
          qty: number;
          status: string;
          store_id: string;
        };
        ComputedFields: never;
        Insert: {
          contact: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          medicine_id: string;
          qty: number;
          status?: string;
          store_id: string;
        };
        Update: {
          contact?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          medicine_id?: string;
          qty?: number;
          status?: string;
          store_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reservations_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: false;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reservations_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          batch_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          qty: number;
          ref_id: string | null;
          store_id: string;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          qty: number;
          ref_id?: string | null;
          store_id: string;
          type: string;
        };
        Update: {
          batch_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          qty?: number;
          ref_id?: string | null;
          store_id?: string;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      store_private: {
        Row: {
          gstin: string | null;
          licence_no: string;
          store_id: string;
        };
        ComputedFields: never;
        Insert: {
          gstin?: string | null;
          licence_no: string;
          store_id: string;
        };
        Update: {
          gstin?: string | null;
          licence_no?: string;
          store_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "store_private_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: true;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      store_stock: {
        Row: {
          best_price: number | null;
          medicine_id: string;
          mrp: number | null;
          nearest_expiry: string | null;
          qty: number;
          store_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          best_price?: number | null;
          medicine_id: string;
          mrp?: number | null;
          nearest_expiry?: string | null;
          qty: number;
          store_id: string;
          updated_at?: string;
        };
        Update: {
          best_price?: number | null;
          medicine_id?: string;
          mrp?: number | null;
          nearest_expiry?: string | null;
          qty?: number;
          store_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "store_stock_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: false;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_stock_store_id_fkey";
            columns: ["store_id"];
            isOneToOne: false;
            referencedRelation: "stores";
            referencedColumns: ["id"];
          },
        ];
      };
      stores: {
        Row: {
          address: string;
          badges: string[];
          city: string;
          geog: unknown;
          hours: NonNullable<Json>;
          id: string;
          name: string;
          owner_id: string | null;
          pharmacist_name: string | null;
          phone: string;
          pincode: string;
          source: string;
          verified: boolean;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          badges?: string[];
          city?: string;
          geog: unknown;
          hours?: NonNullable<Json>;
          id?: string;
          name: string;
          owner_id?: string | null;
          pharmacist_name?: string | null;
          phone: string;
          pincode: string;
          source: string;
          verified?: boolean;
        };
        Update: {
          address?: string;
          badges?: string[];
          city?: string;
          geog?: unknown;
          hours?: NonNullable<Json>;
          id?: string;
          name?: string;
          owner_id?: string | null;
          pharmacist_name?: string | null;
          phone?: string;
          pincode?: string;
          source?: string;
          verified?: boolean;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_stock: {
        Args: {
          batch_no: string;
          expiry: string;
          medicine_id: string;
          mrp: number;
          purchase_price: number;
          qty: number;
          selling_price: number;
          store_id: string;
        };
        Returns: string;
      };
      add_stock_bulk: { Args: { rows: Json }; Returns: number };
      adjust_stock: {
        Args: { batch_id: string; qty: number; store_id: string };
        Returns: undefined;
      };
      basket_candidates: {
        Args: {
          lat: number;
          lng: number;
          medicine_ids: string[];
          radius_km: number;
        };
        Returns: {
          availability: string;
          distance_km: number;
          medicine_id: string;
          mrp: number;
          price: number;
          store_id: string;
        }[];
      };
      batch_qty: { Args: { b: string }; Returns: number };
      categories: {
        Args: Record<PropertyKey, never>;
        Returns: {
          category: string;
          count: number;
        }[];
      };
      confirm_reservation: {
        Args: {
          payment_mode: string;
          reservation_id: string;
          rx_details?: Json;
        };
        Returns: Json;
      };
      create_deal: {
        Args: {
          category: string;
          discount_pct: number;
          medicine_id: string;
          store_id: string;
          valid_from: string;
          valid_to: string;
        };
        Returns: string;
      };
      create_invoice: {
        Args: {
          customer?: Json;
          discount?: number;
          items: Json;
          payment_mode: string;
          rx_details?: Json;
          store_id: string;
        };
        Returns: Json;
      };
      deals_near: {
        Args: { lat: number; lng: number; radius_km: number };
        Returns: {
          category: string | null;
          discount_pct: number;
          id: string;
          medicine_id: string | null;
          store_id: string;
          type: string;
          valid_from: string;
          valid_to: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "deals";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      effective_price: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["batches"]["Row"],
            Database["public"]["Tables"]["batches"]["ComputedFields"]
          >;
        };
        Returns: number;
      };
      expire_reservations: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      generic_alternatives: {
        Args: {
          lat: number;
          lng: number;
          medicine_id: string;
          radius_km: number;
        };
        Returns: Database["public"]["CompositeTypes"]["alternative_public"][];
        SetofOptions: {
          from: "*";
          to: "alternative_public";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      list_expiring: {
        Args: { days?: number; store_id: string };
        Returns: {
          batch_no: string;
          expiry_date: string;
          id: string;
          medicine_id: string;
          mrp: number;
          purchase_price: number;
          selling_price: number;
          store_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "batches";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      lock_store: { Args: { s: string }; Returns: undefined };
      medicine_store_prices: {
        Args: {
          lat: number;
          lng: number;
          medicine_id: string;
          radius_km: number;
        };
        Returns: Database["public"]["CompositeTypes"]["price_public"][];
        SetofOptions: {
          from: "*";
          to: "price_public";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      nearby_stores: {
        Args: { lat: number; lng: number; radius_km: number };
        Returns: Database["public"]["CompositeTypes"]["store_public"][];
        SetofOptions: {
          from: "*";
          to: "store_public";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      onboard_store: {
        Args: {
          address: string;
          gstin?: string;
          hours?: Json;
          lat: number;
          licence_no: string;
          lng: number;
          name: string;
          pharmacist_name: string;
          phone: string;
          pincode: string;
        };
        Returns: string;
      };
      owns_store: { Args: { s: string }; Returns: boolean };
      refresh_stock: { Args: { m: string; s: string }; Returns: undefined };
      release_reservation: {
        Args: { expired?: boolean; reservation_id: string };
        Returns: undefined;
      };
      reserve_item: {
        Args: {
          contact: string;
          medicine_id: string;
          qty: number;
          store_id: string;
        };
        Returns: {
          contact: string;
          created_at: string;
          expires_at: string;
          id: string;
          medicine_id: string;
          qty: number;
          status: string;
          store_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      search_medicines: {
        Args: {
          lat: number;
          lim?: number;
          lng: number;
          q: string;
          radius_km: number;
        };
        Returns: {
          brand: string;
          category: string;
          composition: Json;
          form: string;
          generic_name: string;
          is_jan_aushadhi: boolean;
          manufacturer: string;
          medicine_id: string;
          min_price: number;
          mrp: number;
          pack_size: string;
          rx_required: boolean;
          salt_key: string;
          stores_count: number;
          strength: string;
        }[];
      };
      set_price: {
        Args: { batch_id: string; price: number; store_id: string };
        Returns: undefined;
      };
      store_detail: { Args: { store_id: string }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      alternative_public: {
        medicine_id: string | null;
        brand: string | null;
        min_price: number | null;
        is_jan_aushadhi: boolean | null;
        savings_pct: number | null;
      };
      price_public: {
        store_id: string | null;
        store_name: string | null;
        address: string | null;
        phone: string | null;
        lat: number | null;
        lng: number | null;
        distance_km: number | null;
        badges: string[] | null;
        source: string | null;
        pharmacist_name: string | null;
        verified: boolean | null;
        is_open: boolean | null;
        medicine_id: string | null;
        price: number | null;
        mrp: number | null;
        availability: string | null;
        updated_at: string | null;
        deals: Json | null;
      };
      store_public: {
        store_id: string | null;
        store_name: string | null;
        address: string | null;
        phone: string | null;
        lat: number | null;
        lng: number | null;
        distance_km: number | null;
        badges: string[] | null;
        source: string | null;
        pharmacist_name: string | null;
        verified: boolean | null;
        is_open: boolean | null;
      };
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
