import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CryptoOperation } from './crypto-operation.entity';
import { CryptoController } from './crypto.controller';
import { CryptoService } from './crypto.service';

@Module({
  imports: [TypeOrmModule.forFeature([CryptoOperation])],
  controllers: [CryptoController],
  providers: [CryptoService],
})
export class CryptoModule {}
