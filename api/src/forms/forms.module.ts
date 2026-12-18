import { Module } from '@nestjs/common';
import { HolidaysModule } from '../holidays/holidays.module';
import { StudentDirectoryModule } from '../student-directory/student-directory.module';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';

@Module({ imports: [HolidaysModule, StudentDirectoryModule], controllers: [FormsController], providers: [FormsService], exports: [FormsService] })
export class FormsModule {}
