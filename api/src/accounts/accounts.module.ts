import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { AccountDeletionService } from './account-deletion.service';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';

@Module({ imports: [FilesModule], controllers: [AccountsController], providers: [AccountsService, AccountDeletionService] })
export class AccountsModule {}
