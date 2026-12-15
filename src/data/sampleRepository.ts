import type {
  FileRecord,
  Category,
  FileSource,
  WatchedFolder,
  StorageStats,
  DashboardStats,
  FileQueryOptions,
  OrganizationOperation,
  OrganizationMoveRequest,
} from '../types';
import type { FileRepository } from './FileRepository';

// Sample categories matching the blueprint
const SAMPLE_CATEGORIES: Category[] = [
  { id: 1, name: 'Images' },
  { id: 2, name: 'Videos' },
  { id: 3, name: 'Audio' },
  { id: 4, name: 'Documents' },
  { id: 5, name: 'Archives' },
  { id: 6, name: 'Editing Assets' },
  { id: 7, name: 'Installers' },
  { id: 8, name: 'Other' },
];

// Sample file records - DEMO DATA ONLY
const SAMPLE_FILES: FileRecord[] = [
  // Images
  {
    id: 1,
    folder_id: 1,
    path: '/Downloads/photo_001.jpg',
    name: 'photo_001.jpg',
    extension: 'jpg',
    category_id: 1,
    size_bytes: 2456789,
    created_at: '2024-11-15T10:30:00Z',
    modified_at: '2024-11-20T14:22:00Z',
    is_favorite: true,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 2,
    folder_id: 1,
    path: '/Downloads/screenshot.png',
    name: 'screenshot.png',
    extension: 'png',
    category_id: 1,
    size_bytes: 1024567,
    created_at: '2024-11-28T09:15:00Z',
    modified_at: '2024-11-28T09:15:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 3,
    folder_id: 1,
    path: '/Downloads/wallpaper.webp',
    name: 'wallpaper.webp',
    extension: 'webp',
    category_id: 1,
    size_bytes: 5678901,
    created_at: '2024-11-10T16:45:00Z',
    modified_at: '2024-11-10T16:45:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Videos
  {
    id: 4,
    folder_id: 1,
    path: '/Downloads/tutorial_part1.mp4',
    name: 'tutorial_part1.mp4',
    extension: 'mp4',
    category_id: 2,
    size_bytes: 156789012,
    created_at: '2024-11-22T11:00:00Z',
    modified_at: '2024-11-22T11:00:00Z',
    is_favorite: true,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 5,
    folder_id: 1,
    path: '/Downloads/footage_clip.mov',
    name: 'footage_clip.mov',
    extension: 'mov',
    category_id: 2,
    size_bytes: 234567890,
    created_at: '2024-11-25T13:30:00Z',
    modified_at: '2024-11-25T13:30:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Audio
  {
    id: 6,
    folder_id: 1,
    path: '/Downloads/background_music.mp3',
    name: 'background_music.mp3',
    extension: 'mp3',
    category_id: 3,
    size_bytes: 5678901,
    created_at: '2024-11-18T08:20:00Z',
    modified_at: '2024-11-18T08:20:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 7,
    folder_id: 1,
    path: '/Downloads/podcast_episode.wav',
    name: 'podcast_episode.wav',
    extension: 'wav',
    category_id: 3,
    size_bytes: 45678901,
    created_at: '2024-11-20T10:00:00Z',
    modified_at: '2024-11-20T10:00:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Documents
  {
    id: 8,
    folder_id: 1,
    path: '/Downloads/project_brief.pdf',
    name: 'project_brief.pdf',
    extension: 'pdf',
    category_id: 4,
    size_bytes: 1234567,
    created_at: '2024-11-12T14:00:00Z',
    modified_at: '2024-11-15T09:30:00Z',
    is_favorite: true,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 9,
    folder_id: 1,
    path: '/Downloads/notes.txt',
    name: 'notes.txt',
    extension: 'txt',
    category_id: 4,
    size_bytes: 4567,
    created_at: '2024-11-29T16:45:00Z',
    modified_at: '2024-11-30T11:20:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 10,
    folder_id: 1,
    path: '/Downloads/report.docx',
    name: 'report.docx',
    extension: 'docx',
    category_id: 4,
    size_bytes: 234567,
    created_at: '2024-11-21T10:15:00Z',
    modified_at: '2024-11-26T15:45:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Archives
  {
    id: 11,
    folder_id: 1,
    path: '/Downloads/backup.zip',
    name: 'backup.zip',
    extension: 'zip',
    category_id: 5,
    size_bytes: 89012345,
    created_at: '2024-11-05T09:00:00Z',
    modified_at: '2024-11-05T09:00:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 12,
    folder_id: 1,
    path: '/Downloads/resources.7z',
    name: 'resources.7z',
    extension: '7z',
    category_id: 5,
    size_bytes: 45678901,
    created_at: '2024-11-14T12:30:00Z',
    modified_at: '2024-11-14T12:30:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Editing Assets and Plugins
  {
    id: 13,
    folder_id: 1,
    path: '/Downloads/color_grade.cube',
    name: 'color_grade.cube',
    extension: 'cube',
    category_id: 6,
    size_bytes: 12345,
    created_at: '2024-11-16T11:20:00Z',
    modified_at: '2024-11-16T11:20:00Z',
    is_favorite: true,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  {
    id: 14,
    folder_id: 1,
    path: '/Downloads/transition.drx',
    name: 'transition.drx',
    extension: 'drx',
    category_id: 6,
    size_bytes: 567890,
    created_at: '2024-11-19T14:15:00Z',
    modified_at: '2024-11-19T14:15:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Installers
  {
    id: 15,
    folder_id: 1,
    path: '/Downloads/software_installer.exe',
    name: 'software_installer.exe',
    extension: 'exe',
    category_id: 7,
    size_bytes: 123456789,
    created_at: '2024-11-08T10:00:00Z',
    modified_at: '2024-11-08T10:00:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
  // Other
  {
    id: 16,
    folder_id: 1,
    path: '/Downloads/unknown_file.xyz',
    name: 'unknown_file.xyz',
    extension: 'xyz',
    category_id: 8,
    size_bytes: 7890,
    created_at: '2024-11-27T17:30:00Z',
    modified_at: '2024-11-27T17:30:00Z',
    is_favorite: false,
    is_missing: false,
    scanned_at: '2024-12-01T08:00:00Z',
    smart_category: null,
    smart_category_manual: false,
  },
];

// Sample file sources
const SAMPLE_SOURCES: FileSource[] = [
  {
    file_id: 1,
    website: 'pinterest.com',
    browser: 'Chrome',
    page_url: 'https://pinterest.com/pin/12345',
    referrer_url: 'https://pinterest.com/search/photos',
    download_url: 'https://i.pinimg.com/originals/photo_001.jpg',
    captured_at: '2024-11-15T10:30:00Z',
  },
  {
    file_id: 2,
    website: 'pinterest.com',
    browser: 'Chrome',
    page_url: 'https://pinterest.com/pin/67890',
    referrer_url: 'https://pinterest.com/search/photos',
    download_url: 'https://i.pinimg.com/originals/screenshot.png',
    captured_at: '2024-11-28T09:15:00Z',
  },
  {
    file_id: 3,
    website: 'pinterest.com',
    browser: 'Chrome',
    page_url: 'https://pinterest.com/pin/11111',
    referrer_url: 'https://pinterest.com/search/photos',
    download_url: 'https://i.pinimg.com/originals/wallpaper.webp',
    captured_at: '2024-11-10T16:45:00Z',
  },
  {
    file_id: 4,
    website: 'youtube.com',
    browser: 'Chrome',
    page_url: 'https://youtube.com/watch?v=abc123',
    referrer_url: 'https://youtube.com/',
    download_url: 'https://youtube.com/download/tutorial_part1.mp4',
    captured_at: '2024-11-22T11:00:00Z',
  },
  {
    file_id: 5,
    website: 'unknown',
    browser: 'Chrome',
    page_url: null,
    referrer_url: null,
    download_url: null,
    captured_at: '2024-11-25T13:30:00Z',
  },
  {
    file_id: 6,
    website: 'unknown',
    browser: 'Chrome',
    page_url: null,
    referrer_url: null,
    download_url: null,
    captured_at: '2024-11-18T08:20:00Z',
  },
  {
    file_id: 7,
    website: 'unknown',
    browser: 'Chrome',
    page_url: null,
    referrer_url: null,
    download_url: null,
    captured_at: '2024-11-20T10:00:00Z',
  },
  {
    file_id: 8,
    website: 'unknown',
    browser: 'Chrome',
    page_url: null,
    referrer_url: null,
    download_url: null,
    captured_at: '2024-11-12T14:00:00Z',
  },
  {
    file_id: 9,
    website: 'unknown',
    browser: 'Chrome',
    page_url: null,
    referrer_url: null,
    download_url: null,
    captured_at: '2024-11-29T16:45:00Z',
  },
  {
    file_id: 10,
    website: 'unknown',
    browser: 'Chrome',
    page_url: null,
    referrer_url: null,
    download_url: null,
    captured_at: '2024-11-21T10:15:00Z',
  },
];

// Sample watched folder
const SAMPLE_WATCHED_FOLDER: WatchedFolder = {
  id: 1,
  path: '/Downloads',
  last_scanned_at: '2024-12-01T08:00:00Z',
};

/**
 * SampleRepository implementation
 * 
 * This uses in-memory sample data for web demo and development.
 * All data is clearly marked as DEMO DATA and should never be confused
 * with real files from the user's filesystem.
 */
export class SampleRepository implements FileRepository {
  private files: FileRecord[] = this.restoreFiles();
  private categories: Category[] = [...SAMPLE_CATEGORIES];
  private sources: FileSource[] = [...SAMPLE_SOURCES];
  private watchedFolders: WatchedFolder[] = this.restoreWatchedFolders();
  private operations: OrganizationOperation[] = this.restoreOperations();
  private nextOperationId = this.operations.reduce((max, operation) => Math.max(max, operation.id), 0) + 1;

  private restoreFiles(): FileRecord[] {
    const withDefaults = (file: FileRecord): FileRecord => Object.assign(
      { smart_category: null, smart_category_manual: false },
      file,
    );
    if (typeof localStorage === 'undefined') return SAMPLE_FILES.map(file => withDefaults({ ...file }));
    try {
      const saved = localStorage.getItem('tidynest.demo.files');
      return saved
        ? (JSON.parse(saved) as FileRecord[]).map(withDefaults)
        : SAMPLE_FILES.map(file => withDefaults({ ...file }));
    } catch {
      return SAMPLE_FILES.map(file => withDefaults({ ...file }));
    }
  }

  private restoreOperations(): OrganizationOperation[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const saved = localStorage.getItem('tidynest.demo.operations');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  private restoreWatchedFolders(): WatchedFolder[] {
    if (typeof localStorage === 'undefined') return [{ ...SAMPLE_WATCHED_FOLDER }];
    try {
      const saved = localStorage.getItem('tidynest.demo.watchedFolders');
      return saved ? JSON.parse(saved) : [{ ...SAMPLE_WATCHED_FOLDER }];
    } catch {
      return [{ ...SAMPLE_WATCHED_FOLDER }];
    }
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem('tidynest.demo.files', JSON.stringify(this.files));
    localStorage.setItem('tidynest.demo.operations', JSON.stringify(this.operations));
    localStorage.setItem('tidynest.demo.watchedFolders', JSON.stringify(this.watchedFolders));
  }

  // === Helper Methods ===

  private applyFilters(files: FileRecord[], filters?: FileQueryOptions['filters']): FileRecord[] {
    if (!filters) return files;

    let result = files;

    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      result = result.filter(f => 
        f.name.toLowerCase().includes(searchLower) ||
        f.path.toLowerCase().includes(searchLower)
      );
    }

    if (filters.category_id !== undefined) {
      result = result.filter(f => f.category_id === filters.category_id);
    }

    if (filters.is_favorite !== undefined) {
      result = result.filter(f => f.is_favorite === filters.is_favorite);
    }

    if (filters.source) {
      const fileIdsWithSource = this.sources
        .filter(s => s.website === filters.source || s.browser === filters.source)
        .map(s => s.file_id);
      result = result.filter(f => fileIdsWithSource.includes(f.id));
    }

    return result;
  }

  private applySort(files: FileRecord[], sort?: FileQueryOptions['sort']): FileRecord[] {
    if (!sort) return files;

    const sorted = [...files];
    const { field, direction } = sort;

    sorted.sort((a, b) => {
      let comparison = 0;
      
      switch (field) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'size_bytes':
          comparison = a.size_bytes - b.size_bytes;
          break;
        case 'modified_at':
          comparison = new Date(a.modified_at || 0).getTime() - new Date(b.modified_at || 0).getTime();
          break;
        case 'created_at':
          comparison = new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
          break;
      }

      return direction === 'desc' ? -comparison : comparison;
    });

    return sorted;
  }

  private applyPagination(files: FileRecord[], limit?: number, offset?: number): FileRecord[] {
    let result = files;
    
    if (offset !== undefined && offset > 0) {
      result = result.slice(offset);
    }
    
    if (limit !== undefined && limit > 0) {
      result = result.slice(0, limit);
    }

    return result;
  }

  // === File Operations ===

  async getFiles(options?: FileQueryOptions): Promise<FileRecord[]> {
    let result = this.files;
    result = this.applyFilters(result, options?.filters);
    result = this.applySort(result, options?.sort);
    result = this.applyPagination(result, options?.limit, options?.offset);
    return result;
  }

  async getFilesByCategory(categoryId: number, options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, category_id: categoryId },
    });
  }

  async searchFiles(query: string, options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, search: query },
    });
  }

  async getFileById(id: number): Promise<FileRecord | null> {
    return this.files.find(f => f.id === id) || null;
  }

  async toggleFavorite(fileId: number): Promise<FileRecord> {
    const file = this.files.find(f => f.id === fileId);
    if (!file) {
      throw new Error(`File with id ${fileId} not found`);
    }
    
    file.is_favorite = !file.is_favorite;
    this.persist();
    return file;
  }

  async setSmartCategory(fileId: number, smartCategory: string | null): Promise<FileRecord> {
    const file = this.files.find(f => f.id === fileId);
    if (!file) {
      throw new Error(`File with id ${fileId} not found`);
    }
    file.smart_category = smartCategory;
    file.smart_category_manual = smartCategory !== null;
    this.persist();
    return file;
  }

  async getFavorites(options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, is_favorite: true },
    });
  }

  // === Statistics ===

  async getStorageStats(): Promise<StorageStats> {
    const totalFiles = this.files.length;
    const totalSizeBytes = this.files.reduce((sum, f) => sum + f.size_bytes, 0);
    const categoryStorage = await this.getCategoryStorage();

    return {
      total_files: totalFiles,
      total_size_bytes: totalSizeBytes,
      category_storage: categoryStorage,
    };
  }

  async getCategoryStorage(): Promise<StorageStats['category_storage']> {
    const categoryMap = new Map<number, { size: number; count: number }>();

    this.files.forEach(file => {
      const current = categoryMap.get(file.category_id) || { size: 0, count: 0 };
      categoryMap.set(file.category_id, {
        size: current.size + file.size_bytes,
        count: current.count + 1,
      });
    });

    const totalSize = Array.from(categoryMap.values()).reduce((sum, v) => sum + v.size, 0);

    return Array.from(categoryMap.entries()).map(([categoryId, data]) => {
      const category = this.categories.find(c => c.id === categoryId);
      return {
        category_id: categoryId,
        category_name: category?.name || 'Unknown',
        size_bytes: data.size,
        file_count: data.count,
        percentage: totalSize > 0 ? (data.size / totalSize) * 100 : 0,
      };
    });
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const storageStats = await this.getStorageStats();
    const recentFiles = await this.getRecentFiles(5);
    const largestFiles = await this.getLargestFiles(5);

    return {
      total_files: storageStats.total_files,
      total_size_bytes: storageStats.total_size_bytes,
      category_storage: storageStats.category_storage,
      recent_files: recentFiles,
      largest_files: largestFiles,
    };
  }

  async getRecentFiles(limit: number = 10): Promise<FileRecord[]> {
    return this.getFiles({
      sort: { field: 'modified_at', direction: 'desc' },
      limit,
    });
  }

  async getLargestFiles(limit: number = 10): Promise<FileRecord[]> {
    return this.getFiles({
      sort: { field: 'size_bytes', direction: 'desc' },
      limit,
    });
  }

  // === Categories ===

  async getCategories(): Promise<Category[]> {
    return [...this.categories];
  }

  async getCategoryById(id: number): Promise<Category | null> {
    return this.categories.find(c => c.id === id) || null;
  }

  async getCategoryByName(name: string): Promise<Category | null> {
    return this.categories.find(c => c.name === name) || null;
  }

  // === Sources ===

  async getFileSource(fileId: number): Promise<FileSource | null> {
    return this.sources.find(s => s.file_id === fileId) || null;
  }

  async getSources(): Promise<string[]> {
    const sources = new Set<string>();
    this.sources.forEach(s => {
      if (s.website) sources.add(s.website);
      if (s.browser) sources.add(s.browser);
    });
    return Array.from(sources);
  }

  async getFilesBySource(source: string, options?: FileQueryOptions): Promise<FileRecord[]> {
    return this.getFiles({
      ...options,
      filters: { ...options?.filters, source },
    });
  }

  // === Folders ===

  async getWatchedFolders(): Promise<WatchedFolder[]> {
    return [...this.watchedFolders];
  }

  async addWatchedFolder(path: string): Promise<WatchedFolder> {
    const existing = this.watchedFolders.find(folder => folder.path === path);
    if (existing) return existing;
    const newFolder: WatchedFolder = {
      id: this.watchedFolders.reduce((max, folder) => Math.max(max, folder.id), 0) + 1,
      path,
      last_scanned_at: null,
    };
    this.watchedFolders.push(newFolder);
    this.persist();
    return newFolder;
  }

  async removeWatchedFolder(folderId: number): Promise<void> {
    this.watchedFolders = this.watchedFolders.filter(folder => folder.id !== folderId);
    this.persist();
  }

  async updateFolderScanTime(folderId: number): Promise<void> {
    const folder = this.watchedFolders.find(f => f.id === folderId);
    if (folder) {
      folder.last_scanned_at = new Date().toISOString();
    }
  }

  async getOrganizationOperations(): Promise<OrganizationOperation[]> {
    return [...this.operations].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async applyOrganization(moves: OrganizationMoveRequest[]): Promise<OrganizationOperation> {
    if (moves.length === 0) throw new Error('Select at least one file');
    const operation: OrganizationOperation = {
      id: this.nextOperationId++, operation_type: 'organize', status: 'completed',
      created_at: new Date().toISOString(), file_operations: [], total_files: moves.length,
      successful_files: 0, failed_files: 0,
    };
    for (const move of moves) {
      const file = this.files.find(item => item.id === move.file_id);
      if (!file || !move.destination_path.trim()) {
        operation.file_operations.push({ file_id: move.file_id, original_path: file?.path ?? '', destination_path: move.destination_path, status: 'failed', error: 'File or destination is unavailable' });
        operation.failed_files++;
        continue;
      }
      const originalPath = file.path;
      const requested = move.destination_path.replace(/[\\/]+/g, '/').replace(/\/$/, '');
      const slash = requested.lastIndexOf('/');
      const directory = slash >= 0 ? requested.slice(0, slash) : '';
      const filename = slash >= 0 ? requested.slice(slash + 1) : requested;
      const dot = filename.lastIndexOf('.');
      const stem = dot > 0 ? filename.slice(0, dot) : filename;
      const extension = dot > 0 ? filename.slice(dot) : '';
      let destination = requested;
      let suffix = 2;
      const destinationIsOccupied = () => this.files.some(
        item => item.id !== file.id && item.path.toLowerCase() === destination.toLowerCase()
      )
      if (move.conflict_resolution === 'skip' && destinationIsOccupied()) {
        operation.file_operations.push({
          file_id: move.file_id,
          original_path: originalPath,
          destination_path: requested,
          status: 'failed',
          error: 'Destination already exists; skipped by duplicate handling preference',
        });
        operation.failed_files++;
        continue;
      }
      while (destinationIsOccupied()) {
        destination = `${directory ? `${directory}/` : ''}${stem} (${suffix++})${extension}`;
      }
      file.path = destination;
      file.name = destination.split('/').pop() || file.name;
      operation.file_operations.push({ file_id: file.id, original_path: originalPath, destination_path: destination, status: 'completed' });
      operation.successful_files++;
    }
    if (operation.failed_files && operation.successful_files) operation.status = 'partially_completed';
    else if (operation.failed_files) operation.status = 'failed';
    this.operations.unshift(operation);
    this.persist();
    return operation;
  }

  async undoOrganization(operationId: number): Promise<OrganizationOperation> {
    const operation = this.operations.find(item => item.id === operationId);
    if (!operation) throw new Error('Operation not found');
    if (operation.status === 'undone') throw new Error('This operation has already been undone');
    if (operation.status === 'failed') throw new Error('No successfully completed files are available to undo');
    if (!operation.file_operations.some(item => item.status === 'completed')) {
      throw new Error('No files remain available to undo');
    }
    let restored = 0;
    let failed = 0;
    let restoredItems = 0;
    for (const item of operation.file_operations) {
      if (item.status !== 'completed') continue;
      const file = this.files.find(candidate => candidate.id === item.file_id);
      const occupied = this.files.some(candidate => candidate.id !== item.file_id && candidate.path.toLowerCase() === item.original_path.toLowerCase());
      if (!file || file.path !== item.destination_path || occupied) {
        failed++;
        item.status = 'failed';
        item.error = 'Destination conflict or file is no longer at the moved location';
        continue;
      }
      file.path = item.original_path;
      file.name = item.original_path.split(/[\\/]/).pop() || file.name;
      item.status = 'undone';
      restored++;
      restoredItems++;
    }
    operation.status = failed ? (restored ? 'partially_completed' : 'failed') : 'undone';
    operation.operation_type = 'undo';
    operation.successful_files = restoredItems;
    operation.failed_files = failed;
    this.persist();
    return operation;
  }

  resetDemoData(): void {
    this.files = SAMPLE_FILES.map(file => ({ ...file }));
    this.operations = [];
    this.watchedFolders = [{ ...SAMPLE_WATCHED_FOLDER }];
    this.nextOperationId = 1;
    this.persist();
  }

  // scanFolder and saveScanResults are not implemented in sample repository
  // as they require real filesystem access (desktop only)
}

// Export singleton instance
export const sampleRepository = new SampleRepository();
