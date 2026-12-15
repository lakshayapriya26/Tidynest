// File record matching the database schema
export interface FileRecord {
  id: number;
  folder_id: number;
  path: string;
  name: string;
  extension: string | null;
  category_id: number;
  size_bytes: number;
  created_at: string | null;
  modified_at: string | null;
  is_favorite: boolean;
  is_missing: boolean;
  scanned_at: string;
  smart_category: string | null;
  smart_category_manual: boolean;
}

// Category information
export interface Category {
  id: number;
  name: string;
}

// File source metadata (only exists when captured)
export interface FileSource {
  file_id: number;
  website: string | null;
  browser: string | null;
  page_url: string | null;
  referrer_url: string | null;
  download_url: string | null;
  captured_at: string;
}

// Watched folder
export interface WatchedFolder {
  id: number;
  path: string;
  last_scanned_at: string | null;
}

// Storage statistics
export interface StorageStats {
  total_files: number;
  total_size_bytes: number;
  category_storage: CategoryStorage[];
}

// Storage per category
export interface CategoryStorage {
  category_id: number;
  category_name: string;
  size_bytes: number;
  file_count: number;
  percentage: number;
}

// Dashboard statistics
export interface DashboardStats {
  total_files: number;
  total_size_bytes: number;
  category_storage: CategoryStorage[];
  recent_files: FileRecord[];
  largest_files: FileRecord[];
}

export interface ScanProgress {
  current_file: string;
  files_scanned: number;
  total_files: number;
}

// A path the scanner could not read; reported instead of aborting the scan.
export interface ScanWarning {
  path: string;
  reason: string;
}

// Outcome of re-authorizing a persisted folder for previews and file access.
export interface FolderRestoreResult {
  path: string;
  accessible: boolean;
  error?: string;
}

// Filter options for file queries
export interface FileFilters {
  search?: string;
  category_id?: number;
  source?: string;
  is_favorite?: boolean;
}

// Sort options
export type SortField = 'name' | 'size_bytes' | 'modified_at' | 'created_at';
export type SortDirection = 'asc' | 'desc';

export interface SortOptions {
  field: SortField;
  direction: SortDirection;
}

// Combined query options
export interface FileQueryOptions {
  filters?: FileFilters;
  sort?: SortOptions;
  limit?: number;
  offset?: number;
}

// Operation status
 export type OperationStatus = 'pending' | 'completed' | 'partially_completed' | 'failed' | 'undone';

// Individual file operation
export interface FileOperation {
  file_id: number;
  original_path: string;
  destination_path: string;
  status: 'pending' | 'completed' | 'failed' | 'undone';
  error?: string;
}

// Organization operation
export interface OrganizationOperation {
  id: number;
  operation_type: 'organize' | 'undo';
  status: OperationStatus;
  created_at: string;
  file_operations: FileOperation[];
  total_files: number;
  successful_files: number;
  failed_files: number;
}

// Proposed file move
export interface ProposedMove {
  file_id: number;
  file_name: string;
  original_path: string;
  destination_path: string;
  category_name: string;
  is_duplicate: boolean;
  conflict_resolution?: 'skip' | 'rename';
  preview_status?: 'ready' | 'will_skip' | 'failed';
  preview_error?: string;
}

export interface OrganizationMoveRequest {
  file_id: number;
  destination_path: string;
  conflict_resolution?: 'skip' | 'rename';
}
