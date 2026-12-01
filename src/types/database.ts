
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "attachments": {
                  Row: {
                    "created_at": string,"file_name": string,"file_name_key": string | null,"id": string,"mime_type": string,"note_id": string | null,"size_bytes": number,"storage_path": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"file_name_key"?: never,"id"?: string,"mime_type": string,"note_id"?: string | null,"size_bytes": number,"storage_path": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"file_name_key"?: never,"id"?: string,"mime_type"?: string,"note_id"?: string | null,"size_bytes"?: number,"storage_path"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attachments_note_fk"
      columns: ["note_id","user_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"folders": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"name_key": string | null,"parent_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"name_key"?: never,"parent_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"name_key"?: never,"parent_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "folders_parent_fk"
      columns: ["parent_id","user_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"note_links": {
                  Row: {
                    "alias": string | null,"id": number,"is_embed": boolean,"position": number,"source_note_id": string,"target_heading": string | null,"target_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias"?: string | null,"id"?: never,"is_embed"?: boolean,"position"?: number,"source_note_id": string,"target_heading"?: string | null,"target_key": string,"user_id"?: string
                  }
                  Update: {
                    "alias"?: string | null,"id"?: never,"is_embed"?: boolean,"position"?: number,"source_note_id"?: string,"target_heading"?: string | null,"target_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_links_source_fk"
      columns: ["source_note_id","user_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"note_tags": {
                  Row: {
                    "note_id": string,"tag_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "note_id": string,"tag_id": string,"user_id"?: string
                  }
                  Update: {
                    "note_id"?: string,"tag_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_tags_note_fk"
      columns: ["note_id","user_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "note_tags_tag_fk"
      columns: ["tag_id","user_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "content": string,"created_at": string,"folder_id": string | null,"id": string,"properties": NonNullable<Json>,"search": unknown,"title": string,"title_key": string | null,"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string,"created_at"?: string,"folder_id"?: string | null,"id"?: string,"properties"?: NonNullable<Json>,"search"?: never,"title": string,"title_key"?: never,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"folder_id"?: string | null,"id"?: string,"properties"?: NonNullable<Json>,"search"?: never,"title"?: string,"title_key"?: never,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_folder_fk"
      columns: ["folder_id","user_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"display_name": string | null,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string | null,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tags": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"name_key": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"name_key"?: never,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"name_key"?: never,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_settings": {
                  Row: {
                    "editor": NonNullable<Json>,"interface": NonNullable<Json>,"keybindings": NonNullable<Json>,"theme": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "editor"?: NonNullable<Json>,"interface"?: NonNullable<Json>,"keybindings"?: NonNullable<Json>,"theme"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "editor"?: NonNullable<Json>,"interface"?: NonNullable<Json>,"keybindings"?: NonNullable<Json>,"theme"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "create_note":
{ Args: { "p_content"?: string,"p_folder_id"?: string,"p_id"?: string,"p_links"?: Json,"p_properties"?: Json,"p_tags"?: (string)[],"p_title": string }; Returns: {
              "content": string,
"created_at": string,
"folder_id": string | null,
"id": string,
"properties": NonNullable<Json>,
"search": unknown,
"title": string,
"title_key": string | null,
"updated_at": string,
"user_id": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "notes"
        isOneToOne: true
        isSetofReturn: false
      } },
"f_unaccent":
{ Args: { "": string }; Returns: string
                           },
"folder_depth":
{ Args: { "p_folder_id": string }; Returns: number
                           },
"get_backlinks":
{ Args: { "p_note_id": string }; Returns: {
              "folder_id": string,"link_count": number,"note_id": string,"snippet": string,"title": string
            }[]
                           },
"get_outgoing_links":
{ Args: { "p_note_id": string }; Returns: {
              "alias": string,"is_embed": boolean,"resolved_note_id": string,"resolved_title": string,"target_heading": string,"target_key": string
            }[]
                           },
"is_valid_item_name":
{ Args: { "p_name": string }; Returns: boolean
                           },
"note_body":
{ Args: { "p_content": string }; Returns: string
                           },
"save_note":
{ Args: { "p_content": string,"p_expected_version": number,"p_links"?: Json,"p_note_id": string,"p_properties"?: Json,"p_tags"?: (string)[] }; Returns: Json
                           },
"search_notes":
{ Args: { "p_folder_id"?: string,"p_limit"?: number,"p_query": string,"p_tag"?: string }; Returns: {
              "folder_id": string,"id": string,"rank": number,"snippet": string,"title": string,"updated_at": string
            }[]
                           },
"sync_note_refs":
{ Args: { "p_links": Json,"p_note_id": string,"p_tags": (string)[] }; Returns: undefined
                           },
"tag_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "name": string,"note_count": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
