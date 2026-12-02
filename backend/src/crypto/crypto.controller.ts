import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../common/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CryptoService } from './crypto.service';
import { CreateOperationDto } from './dto/create-operation.dto';
import { ListOperationsDto } from './dto/list-operations.dto';
import type { User } from '../users/user.entity';

@UseGuards(JwtGuard)
@Controller('crypto')
export class CryptoController {
  constructor(private readonly service: CryptoService) {}

  @Get('operations')
  findAll(@Query() query: ListOperationsDto, @CurrentUser() user: User) {
    return this.service.findAll(query, user);
  }

  @Post('operations')
  create(@Body() dto: CreateOperationDto, @CurrentUser() user: User) {
    return this.service.create(dto, user);
  }
}
