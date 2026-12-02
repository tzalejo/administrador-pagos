import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ServiceTemplatesModule } from './service-templates/service-templates.module';
import { PeriodsModule } from './periods/periods.module';
import { PaymentEntriesModule } from './payment-entries/payment-entries.module';
import { ReportsModule } from './reports/reports.module';
import { User } from './users/user.entity';
import { ServiceTemplate } from './service-templates/service-template.entity';
import { PaymentPeriod } from './periods/payment-period.entity';
import { PaymentEntry } from './payment-entries/payment-entry.entity';
import { Category } from './categories/category.entity';
import { CategoriesModule } from './categories/categories.module';
import { CryptoModule } from './crypto/crypto.module';
import { CryptoOperation } from './crypto/crypto-operation.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot(
      process.env.DATABASE_URL
        ? {
            type: 'postgres',
            url: process.env.DATABASE_URL,
            ssl: { rejectUnauthorized: false },
            entities: [User, ServiceTemplate, PaymentPeriod, PaymentEntry, Category, CryptoOperation],
            synchronize: true,
            autoLoadEntities: true,
          }
        : {
            type: 'postgres',
            host: process.env.DB_HOST ?? 'localhost',
            port: parseInt(process.env.DB_PORT ?? '5432'),
            username: process.env.DB_USER ?? 'pagos_user',
            password: process.env.DB_PASS ?? 'pagos_pass',
            database: process.env.DB_NAME ?? 'pagos_db',
            entities: [User, ServiceTemplate, PaymentPeriod, PaymentEntry, Category, CryptoOperation],
            synchronize: true,
            autoLoadEntities: true,
          },
    ),
    AuthModule,
    UsersModule,
    CategoriesModule,
    ServiceTemplatesModule,
    PeriodsModule,
    PaymentEntriesModule,
    ReportsModule,
    CryptoModule,
  ],
})
export class AppModule {}
