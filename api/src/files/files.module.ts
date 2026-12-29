import { Module } from '@nestjs/common';
import { FileStorageService } from './file-storage.service';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { PageReadsService } from './page-reads.service';
import { TempUploadsService } from './temp-uploads.service';
import { UploadsController } from './uploads.controller';

@Module({
  controllers: [FilesController, UploadsController],
  providers: [FilesService, FileStorageService, PageReadsService, TempUploadsService],
  exports: [FilesService, FileStorageService, PageReadsService, TempUploadsService],
})
export class FilesModule {}
