import { Module } from '@nestjs/common';
import { CleanPagesService } from './clean-pages.service';
import { FileStorageService } from './file-storage.service';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { TempUploadsService } from './temp-uploads.service';
import { UploadsController } from './uploads.controller';

@Module({
  controllers: [FilesController, UploadsController],
  providers: [FilesService, FileStorageService, CleanPagesService, TempUploadsService],
  exports: [FilesService, FileStorageService, CleanPagesService, TempUploadsService],
})
export class FilesModule {}
