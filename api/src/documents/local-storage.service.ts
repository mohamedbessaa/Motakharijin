import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';

@Injectable()
export class LocalStorageService {
  private readonly logger = new Logger(LocalStorageService.name);
  private readonly baseDir: string;

  constructor() {
    // Configurable base storage directory defaulting to ./uploads/documents
    const configuredPath = process.env.LOCAL_STORAGE_PATH || './uploads/documents';
    this.baseDir = path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(process.cwd(), configuredPath);

    this.logger.log(`📁 LocalStorageService initialisé sur le répertoire : ${this.baseDir}`);
  }

  /**
   * Resolves the safe absolute file path for a given storage key.
   */
  private resolveSafePath(key: string): string {
    // Normalize path separators to avoid traversal
    const normalizedKey = key.replace(/\\/g, '/');
    const segments = normalizedKey.split('/').filter((seg) => seg && seg !== '.' && seg !== '..');
    const resolvedPath = path.resolve(this.baseDir, ...segments);

    // Enforce containment within the configured storage directory
    const normalizedBase = path.resolve(this.baseDir);
    if (!resolvedPath.startsWith(normalizedBase)) {
      throw new Error(`Accès non autorisé : tentative de traversée de répertoire détectée pour la clé "${key}".`);
    }

    return resolvedPath;
  }

  /**
   * Writes a file buffer to local disk at the location specified by the key.
   * Automatically creates any necessary parent directories recursively.
   */
  async putObject(
    key: string,
    buffer: Buffer,
    mimeType = 'application/pdf',
  ): Promise<string> {
    const destinationPath = this.resolveSafePath(key);
    const parentDir = path.dirname(destinationPath);

    // Recursively create parent directories if they don't exist
    await fs.mkdir(parentDir, { recursive: true });

    // Write file to disk
    await fs.writeFile(destinationPath, buffer);

    this.logger.log(
      `💾 [LocalStorage] Fichier enregistré avec succès (${mimeType}, ${buffer.length} octets) : ${destinationPath}`,
    );

    return destinationPath;
  }

  /**
   * Reads an object from local disk storage.
   */
  async getObject(key: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(key);
    return fs.readFile(filePath);
  }

  /**
   * Deletes a file from local disk if it exists.
   */
  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    try {
      await fs.unlink(filePath);
      this.logger.log(`🗑️ [LocalStorage] Fichier supprimé : ${filePath}`);
    } catch (err: any) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  /**
   * Returns the absolute path of the base storage directory.
   */
  getBaseDir(): string {
    return this.baseDir;
  }

  /**
   * Returns the absolute path of a stored object.
   */
  getAbsolutePath(key: string): string {
    return this.resolveSafePath(key);
  }
}
