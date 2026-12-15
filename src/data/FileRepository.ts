import type {
  FileRecord,
  Category,
  FileSource,
  WatchedFolder,
  StorageStats,
  DashboardStats,
  FileQueryOptions,
  FolderRestoreResult,
  OrganizationOperation,
  OrganizationMoveRequest,
  ProposedMove,
  ScanProgress,
  ScanWarning,
} from '../types';

/**
 * FileRepository interface
 * 
 * This abstracts the data layer so the UI can work with either:
 * - SQLite repository (desktop app with real filesystem access)
 * - Sample repository (web demo with mock data)
 * 
 * All methods return promises to support both sync and async implementations.
 */
export interface FileRepository {
  // === File Operations ===
  
  /**
   * Get all files with optional filtering and sorting
   */
  getFiles(options?: FileQueryOptions): Promise<FileRecord[]>;
  
  /**
   * Get files by category
   */
  getFilesByCategory(categoryId: number, options?: FileQueryOptions): Promise<FileRecord[]>;
  
  /**
   * Search files by name
   */
  searchFiles(query: string, options?: FileQueryOptions): Promise<FileRecord[]>;
  
  /**
   * Get a single file by ID
   */
  getFileById(id: number): Promise<FileRecord | null>;
  
  /**
   * Toggle favorite status
   */
  toggleFavorite(fileId: number): Promise<FileRecord>;

  /**
   * Set or clear a file's smart organization label.
   * Pass null to return the file to automatic classification.
   */
  setSmartCategory?(fileId: number, smartCategory: string | null): Promise<FileRecord>;
  
  /**
   * Get favorite files
   */
  getFavorites(options?: FileQueryOptions): Promise<FileRecord[]>;
  
  // === Statistics ===
  
  /**
   * Get overall storage statistics
   */
  getStorageStats(): Promise<StorageStats>;
  
  /**
   * Get storage information per category
   */
  getCategoryStorage(): Promise<StorageStats['category_storage']>;
  
  /**
   * Get dashboard statistics (total, recent, largest, category storage)
   */
  getDashboardStats(): Promise<DashboardStats>;
  
  /**
   * Get recent files (sorted by modified_at)
   */
  getRecentFiles(limit?: number): Promise<FileRecord[]>;
  
  /**
   * Get largest files
   */
  getLargestFiles(limit?: number): Promise<FileRecord[]>;
  
  // === Categories ===
  
  /**
   * Get all categories
   */
  getCategories(): Promise<Category[]>;
  
  /**
   * Get a category by ID
   */
  getCategoryById(id: number): Promise<Category | null>;
  
  /**
   * Get a category by name
   */
  getCategoryByName(name: string): Promise<Category | null>;
  
  // === Sources ===
  
  /**
   * Get source information for a file
   */
  getFileSource(fileId: number): Promise<FileSource | null>;
  
  /**
   * Get all unique sources (websites/browsers)
   */
  getSources(): Promise<string[]>;
  
  /**
   * Get files by source
   */
  getFilesBySource(source: string, options?: FileQueryOptions): Promise<FileRecord[]>;
  
  // === Folders ===
  
  /**
   * Get all watched folders
   */
  getWatchedFolders(): Promise<WatchedFolder[]>;
  
  /**
   * Add a watched folder
   */
  addWatchedFolder(path: string): Promise<WatchedFolder>;

  /**
   * Remove a folder from the watched list without changing its contents
   */
  removeWatchedFolder(folderId: number): Promise<void>;
  
  /**
   * Update the last scanned timestamp for a folder
   */
  updateFolderScanTime(folderId: number): Promise<void>;

  getOrganizationOperations(): Promise<OrganizationOperation[]>;
  applyOrganization(moves: OrganizationMoveRequest[]): Promise<OrganizationOperation>;
  planOrganization?(moves: ProposedMove[]): Promise<ProposedMove[]>;
  undoOrganization(operationId: number): Promise<OrganizationOperation>;
  
  // === Scan Operations (Desktop Only) ===
  
  /**
   * Scan a folder and return the discovered files
   * This is only implemented in the desktop SQLite version
   */
  scanFolder?(
    path: string,
    onProgress?: (progress: ScanProgress) => void,
    onWarnings?: (warnings: ScanWarning[]) => void,
  ): Promise<FileRecord[]>;
  
  /**
   * Save scan results to the database
   * This is only implemented in the desktop SQLite version
   */
  saveScanResults?(files: FileRecord[]): Promise<void>;

  selectFolder?(): Promise<string>;
  selectDestinationFolder?(): Promise<string>;
  restoreSelectedFolders?(
    defaultFolderId: number | null,
    destinationPath: string,
  ): Promise<FolderRestoreResult[]>;
  getSetting?(key: string): Promise<string | null>;
  setSetting?(key: string, value: string): Promise<void>;
}
