import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtGuard } from '../common/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CryptoService } from './crypto.service';
import { CryptoPricesService } from './crypto-prices.service';
import { CreateOperationDto } from './dto/create-operation.dto';
import { ListOperationsDto } from './dto/list-operations.dto';
import { MonthlyTotalsDto } from './dto/monthly-totals.dto';
import { UpdateOperationDto } from './dto/update-operation.dto';
import type { User } from '../users/user.entity';

@UseGuards(JwtGuard)
@Controller('crypto')
export class CryptoController {
  constructor(
    private readonly service: CryptoService,
    private readonly pricesService: CryptoPricesService,
  ) {}

  @Get('operations')
  findAll(@Query() query: ListOperationsDto, @CurrentUser() user: User) {
    return this.service.findAll(query, user);
  }

  @Get('holdings')
  holdings(@CurrentUser() user: User) {
    return this.service.holdings(user);
  }

  @Get('prices')
  prices() {
    return this.pricesService.getPrices();
  }

  @Get('monthly')
  monthlyTotals(@Query() { year }: MonthlyTotalsDto, @CurrentUser() user: User) {
    return this.service.monthlyTotals(year, user);
  }

  @Post('operations')
  create(@Body() dto: CreateOperationDto, @CurrentUser() user: User) {
    return this.service.create(dto, user);
  }

  @Patch('operations/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOperationDto,
    @CurrentUser() user: User,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete('operations/:id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.service.remove(id, user);
  }
}
