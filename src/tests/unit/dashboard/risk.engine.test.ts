// ===========================================
// Dashboard Module - Risk Engine Unit Tests
// ===========================================

import { describe, it, expect, beforeEach } from 'vitest';
import {
  RiskEngine,
  type RawComplianceTask,
  type RawNotice,
  type RawGSTReturn,
  type RawReconciliation,
  type AggregatedRiskData,
} from '@/domain/dashboard/risk.engine';
import type { DashboardUserContext } from '@/domain/dashboard/dashboard.types';

describe('RiskEngine', () => {
  let engine: RiskEngine;
  const mockContext: DashboardUserContext = {
    userId: 'user-123',
    firmId: 'firm-123',
    role: 'CA_OWNER',
  };
  
  beforeEach(() => {
    engine = new RiskEngine(mockContext);
  });
  
  describe('computePriorities', () => {
    it('should return empty array when no data', () => {
      const emptyData: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [],
        pendingReturns: [],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(emptyData);
      expect(result).toEqual([]);
    });
    
    it('should prioritize overdue tasks highest', () => {
      const overdueTask: RawComplianceTask = {
        id: 'task-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        title: 'GSTR-3B Filing',
        taskType: 'GSTR3B_FILING',
        dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
        status: 'PENDING',
        priority: 'HIGH',
        assignedToId: null,
        assignedToName: null,
      };
      
      const upcomingTask: RawComplianceTask = {
        id: 'task-2',
        clientId: 'client-2',
        clientName: 'Another Client',
        title: 'TDS Return',
        taskType: 'TDS_RETURN',
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5 days from now
        status: 'PENDING',
        priority: 'MEDIUM',
        assignedToId: null,
        assignedToName: null,
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [overdueTask],
        upcomingTasks: [upcomingTask],
        activeNotices: [],
        pendingReturns: [],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      
      expect(result.length).toBe(2);
      expect(result[0].sourceId).toBe('task-1'); // Overdue should be first
      expect(result[0].riskScore).toBeGreaterThan(result[1].riskScore);
    });
    
    it('should add priority modifier to urgent tasks', () => {
      const urgentTask: RawComplianceTask = {
        id: 'task-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        title: 'GSTR-3B Filing',
        taskType: 'GSTR3B_FILING',
        dueDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        status: 'PENDING',
        priority: 'URGENT',
        assignedToId: null,
        assignedToName: null,
      };
      
      const normalTask: RawComplianceTask = {
        ...urgentTask,
        id: 'task-2',
        priority: 'LOW',
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [urgentTask, normalTask],
        upcomingTasks: [],
        activeNotices: [],
        pendingReturns: [],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      
      const urgentResult = result.find(p => p.sourceId === 'task-1');
      const normalResult = result.find(p => p.sourceId === 'task-2');
      
      expect(urgentResult!.riskScore).toBeGreaterThan(normalResult!.riskScore);
    });
    
    it('should process notices with due dates', () => {
      const notice: RawNotice = {
        id: 'notice-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        title: 'GST Scrutiny Notice',
        noticeType: 'SCRUTINY',
        department: 'GST',
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days from now
        status: 'ACTION_REQUIRED',
        riskLevel: 'HIGH',
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [notice],
        pendingReturns: [],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      
      expect(result.length).toBe(1);
      expect(result[0].category).toBe('NOTICE_DEADLINE');
      expect(result[0].daysUntilDue).toBeLessThanOrEqual(3);
    });
    
    it('should exclude closed notices', () => {
      const closedNotice: RawNotice = {
        id: 'notice-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        title: 'Closed Notice',
        noticeType: 'SCRUTINY',
        department: 'GST',
        dueDate: new Date(),
        status: 'CLOSED',
        riskLevel: 'LOW',
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [closedNotice],
        pendingReturns: [],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      expect(result.length).toBe(0);
    });
    
    it('should process pending GST returns', () => {
      const pendingReturn: RawGSTReturn = {
        id: 'return-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        gstin: '27AAAAA0000A1Z5',
        returnType: 'GSTR3B',
        period: '2026-01',
        status: 'DRAFT',
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [],
        pendingReturns: [pendingReturn],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      
      expect(result.length).toBe(1);
      expect(result[0].category).toBe('GST_FILING_DUE');
    });
    
    it('should exclude filed returns', () => {
      const filedReturn: RawGSTReturn = {
        id: 'return-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        gstin: '27AAAAA0000A1Z5',
        returnType: 'GSTR3B',
        period: '2026-01',
        status: 'FILED',
        dueDate: new Date(),
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [],
        pendingReturns: [filedReturn],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      expect(result.length).toBe(0);
    });
    
    it('should process reconciliation issues', () => {
      const issue: RawReconciliation = {
        id: 'recon-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        period: '2026-01',
        missingIn2BCount: 5,
        missingInBooksCount: 2,
        amountMismatchCount: 1,
        missingIn2BAmount: 150000, // > 1 lakh
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [],
        pendingReturns: [],
        reconciliationIssues: [issue],
      };
      
      const result = engine.computePriorities(data);
      
      expect(result.length).toBe(1);
      expect(result[0].category).toBe('RECONCILIATION_GAP');
      // Should have higher score due to large amount at risk
      expect(result[0].riskScore).toBeGreaterThanOrEqual(65);
    });
    
    it('should exclude issues with no gaps', () => {
      const noIssue: RawReconciliation = {
        id: 'recon-1',
        clientId: 'client-1',
        clientName: 'Test Client',
        period: '2026-01',
        missingIn2BCount: 0,
        missingInBooksCount: 0,
        amountMismatchCount: 0,
        missingIn2BAmount: 0,
      };
      
      const data: AggregatedRiskData = {
        overdueTasks: [],
        upcomingTasks: [],
        activeNotices: [],
        pendingReturns: [],
        reconciliationIssues: [noIssue],
      };
      
      const result = engine.computePriorities(data);
      expect(result.length).toBe(0);
    });
    
    it('should sort by risk score descending', () => {
      const data: AggregatedRiskData = {
        overdueTasks: [
          {
            id: 'task-1',
            clientId: 'client-1',
            clientName: 'Client 1',
            title: 'Task 1',
            taskType: 'GSTR3B_FILING',
            dueDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
            status: 'PENDING',
            priority: 'LOW',
            assignedToId: null,
            assignedToName: null,
          },
        ],
        upcomingTasks: [
          {
            id: 'task-2',
            clientId: 'client-2',
            clientName: 'Client 2',
            title: 'Task 2',
            taskType: 'TDS_RETURN',
            dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
            status: 'PENDING',
            priority: 'HIGH',
            assignedToId: null,
            assignedToName: null,
          },
        ],
        activeNotices: [
          {
            id: 'notice-1',
            clientId: 'client-3',
            clientName: 'Client 3',
            title: 'Notice',
            noticeType: 'SCRUTINY',
            department: 'GST',
            dueDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
            status: 'ACTION_REQUIRED',
            riskLevel: 'HIGH',
          },
        ],
        pendingReturns: [],
        reconciliationIssues: [],
      };
      
      const result = engine.computePriorities(data);
      
      // Verify descending order
      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].riskScore).toBeGreaterThanOrEqual(result[i].riskScore);
      }
    });
  });
});
