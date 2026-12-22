import { Module } from '@nestjs/common';
import { HolidaysModule } from '../holidays/holidays.module';
import { StudentDirectoryModule } from '../student-directory/student-directory.module';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({ imports: [HolidaysModule, StudentDirectoryModule], controllers: [StatsController], providers: [StatsService] })
export class StatsModule {}
