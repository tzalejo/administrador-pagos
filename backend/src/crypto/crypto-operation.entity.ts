import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import type { CostCurrency, OperationSource, OperationType } from './domain/operation-rules';

/** Amounts are numeric(36,18) and travel as decimal strings to avoid float rounding. */
const amount = { type: 'numeric', precision: 36, scale: 18, nullable: true } as const;
const asset = { type: 'varchar', length: 10, nullable: true } as const;

@Entity('crypto_operations')
// Postgres treats NULLs as distinct, so operations without externalId never conflict.
@Unique(['user', 'source', 'externalId'])
@Index(['user', 'executedAt'])
export class CryptoOperation {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  @Column({ type: 'varchar', length: 20 })
  type: OperationType;

  @Column(asset)
  givenAsset: string | null;

  @Column(amount)
  givenAmount: string | null;

  @Column({ ...asset, nullable: false })
  receivedAsset: string;

  @Column({ ...amount, nullable: false })
  receivedAmount: string;

  @Column(asset)
  feeAsset: string | null;

  @Column(amount)
  feeAmount: string | null;

  @Column(amount)
  costAmount: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  costCurrency: CostCurrency | null;

  @Column({ type: 'timestamptz' })
  executedAt: Date;

  @Column({ type: 'varchar', length: 10, default: 'MANUAL' })
  source: OperationSource;

  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
