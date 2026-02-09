'use client';

// ===========================================
// Notice Detail Page
// ===========================================
// View notice details and AI analysis
// ===========================================

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  AlertCircle,
  FileText,
  Clock,
  CheckCircle2,
  Calendar,
  Building2,
  Sparkles,
  RefreshCw,
  Download,
  AlertTriangle,
  Info,
  ListChecks,
  Target,
  Shield,
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

type NoticeStatus = 'RECEIVED' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'RESPONSE_DRAFTED' | 'RESPONSE_SUBMITTED' | 'CLOSED' | 'ESCALATED';
type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

interface NoticeSection {
  title: string;
  content: string;
  importance: 'low' | 'medium' | 'high';
}

interface NoticeDeadline {
  description: string;
  date: string;
  type: 'response' | 'payment' | 'document' | 'appearance' | 'other';
  isExtensible: boolean;
}

interface ActionItem {
  action: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: string;
}

interface NoticeAnalysis {
  id: string;
  summary: string;
  sections: NoticeSection[];
  deadlines: NoticeDeadline[];
  actionChecklist: ActionItem[];
  keyPoints: string[];
  riskLevel: RiskLevel;
  aiModel: string;
  createdAt: string;
  passedGuardrails: boolean;
}

interface NoticeDetail {
  id: string;
  title: string;
  noticeType: string;
  department: string;
  status: NoticeStatus;
  referenceNumber: string | null;
  din: string | null;
  assessmentYear: string | null;
  noticeDate: string | null;
  receivedDate: string;
  dueDate: string | null;
  originalFileName: string;
  originalFileUrl: string;
  hasExtractedText: boolean;
  textCharCount: number;
  notes: string | null;
  client: {
    id: string;
    businessName: string;
    gstin: string | null;
  };
  analysis: NoticeAnalysis | null;
  analysisCount: number;
  disclaimer: string | null;
  canAnalyze: boolean;
  createdAt: string;
}

// ===========================================
// Risk Level Badge
// ===========================================

function RiskBadge({ level }: { level: RiskLevel }) {
  const config: Record<RiskLevel, { color: string; label: string }> = {
    LOW: { color: 'bg-green-100 text-green-800 border-green-200', label: 'Low Risk' },
    MEDIUM: { color: 'bg-yellow-100 text-yellow-800 border-yellow-200', label: 'Medium Risk' },
    HIGH: { color: 'bg-orange-100 text-orange-800 border-orange-200', label: 'High Risk' },
    CRITICAL: { color: 'bg-red-100 text-red-800 border-red-200', label: 'Critical Risk' },
  };

  const { color, label } = config[level] || config.MEDIUM;

  return (
    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium border ${color}`}>
      <Shield className="h-4 w-4" />
      {label}
    </span>
  );
}

// ===========================================
// Priority Badge
// ===========================================

function PriorityBadge({ priority }: { priority: string }) {
  const config: Record<string, string> = {
    urgent: 'bg-red-100 text-red-800',
    high: 'bg-orange-100 text-orange-800',
    medium: 'bg-yellow-100 text-yellow-800',
    low: 'bg-gray-100 text-gray-800',
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${config[priority] || config.medium}`}>
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </span>
  );
}

// ===========================================
// Main Component
// ===========================================

export default function NoticeDetailPage() {
  const { toast } = useToast();
  const router = useRouter();
  const params = useParams();
  const noticeId = params.noticeId as string;

  const [notice, setNotice] = useState<NoticeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  const fetchNotice = useCallback(async () => {
    if (!noticeId) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/notices/${noticeId}`);
      const data = await response.json();

      if (data.success) {
        setNotice(data.data);
      } else {
        toast({
          title: 'Error',
          description: data.error?.message || 'Failed to fetch notice',
          variant: 'destructive',
        });
        router.push('/dashboard/notices');
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load notice',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [noticeId, toast, router]);

  useEffect(() => {
    fetchNotice();
  }, [fetchNotice]);

  const handleAnalyze = async () => {
    if (!notice) return;

    setAnalyzing(true);
    try {
      const response = await fetch('/api/notices/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noticeId: notice.id }),
      });
      const data = await response.json();

      if (data.success) {
        toast({
          title: 'Analysis Complete',
          description: 'AI analysis has been generated. Please review carefully.',
        });
        fetchNotice(); // Refresh to get analysis
      } else {
        toast({
          title: 'Analysis Failed',
          description: data.error?.message || 'Failed to analyze notice',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to analyze notice',
        variant: 'destructive',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => router.push('/dashboard/notices')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (!notice) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => router.push('/dashboard/notices')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
        <Card>
          <CardContent className="py-12 text-center">
            <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">Notice not found</h3>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => router.push('/dashboard/notices')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{notice.title}</h1>
            <p className="text-muted-foreground">
              {notice.department} • {notice.noticeType}
              {notice.referenceNumber && ` • Ref: ${notice.referenceNumber}`}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {notice.canAnalyze && !notice.analysis && (
            <Button onClick={handleAnalyze} disabled={analyzing}>
              {analyzing ? (
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 mr-2" />
              )}
              Analyze with AI
            </Button>
          )}
          <Button variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Download PDF
          </Button>
        </div>
      </div>

      {/* Disclaimer */}
      {notice.disclaimer && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-medium">Important Disclaimer</p>
            <p>{notice.disclaimer}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content - Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* AI Analysis */}
          {notice.analysis ? (
            <>
              {/* Summary */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-primary" />
                      <CardTitle>AI Summary</CardTitle>
                    </div>
                    <RiskBadge level={notice.analysis.riskLevel} />
                  </div>
                  <CardDescription>
                    Generated by {notice.analysis.aiModel} • {new Date(notice.analysis.createdAt).toLocaleString()}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed">{notice.analysis.summary}</p>
                </CardContent>
              </Card>

              {/* Key Points */}
              {notice.analysis.keyPoints.length > 0 && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Target className="h-5 w-5 text-blue-500" />
                      <CardTitle>Key Points</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {notice.analysis.keyPoints.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-blue-500 mt-1 flex-shrink-0" />
                          <span className="text-sm">{point}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}

              {/* Action Checklist */}
              {notice.analysis.actionChecklist.length > 0 && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <ListChecks className="h-5 w-5 text-green-500" />
                      <CardTitle>Action Checklist</CardTitle>
                    </div>
                    <CardDescription>
                      Administrative tasks to help prepare your response (not legal advice)
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {notice.analysis.actionChecklist.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg"
                        >
                          <input type="checkbox" className="mt-1" />
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-medium">{item.action}</span>
                              <PriorityBadge priority={item.priority} />
                            </div>
                            <span className="text-xs text-muted-foreground capitalize">
                              {item.category.replace('_', ' ')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Sections */}
              {notice.analysis.sections.length > 0 && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-purple-500" />
                      <CardTitle>Notice Sections</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {notice.analysis.sections.map((section, idx) => (
                        <div key={idx} className="border-l-2 border-primary/30 pl-4">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-medium text-sm">{section.title}</h4>
                            <span className={`text-xs px-2 py-0.5 rounded ${
                              section.importance === 'high' ? 'bg-red-100 text-red-800' :
                              section.importance === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {section.importance}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground">{section.content}</p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <Card>
              <CardContent className="py-12 text-center">
                {notice.canAnalyze ? (
                  <>
                    <Sparkles className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No AI Analysis Yet</h3>
                    <p className="text-muted-foreground mb-4">
                      Click "Analyze with AI" to generate a summary and action checklist
                    </p>
                    <Button onClick={handleAnalyze} disabled={analyzing}>
                      {analyzing ? (
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-2" />
                      )}
                      Analyze Now
                    </Button>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">Analysis Unavailable</h3>
                    <p className="text-muted-foreground">
                      Text could not be extracted from this PDF. Please review manually.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar - Right Column */}
        <div className="space-y-6">
          {/* Notice Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Notice Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground">Client</p>
                <div className="flex items-center gap-2 mt-1">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{notice.client.businessName}</span>
                </div>
                {notice.client.gstin && (
                  <p className="text-xs text-muted-foreground mt-1">GSTIN: {notice.client.gstin}</p>
                )}
              </div>

              <div>
                <p className="text-xs text-muted-foreground">Status</p>
                <span className="text-sm font-medium capitalize">
                  {notice.status.replace('_', ' ')}
                </span>
              </div>

              {notice.referenceNumber && (
                <div>
                  <p className="text-xs text-muted-foreground">Reference Number</p>
                  <span className="text-sm font-medium">{notice.referenceNumber}</span>
                </div>
              )}

              {notice.din && (
                <div>
                  <p className="text-xs text-muted-foreground">DIN</p>
                  <span className="text-sm font-medium">{notice.din}</span>
                </div>
              )}

              {notice.assessmentYear && (
                <div>
                  <p className="text-xs text-muted-foreground">Assessment Year</p>
                  <span className="text-sm font-medium">{notice.assessmentYear}</span>
                </div>
              )}

              <div>
                <p className="text-xs text-muted-foreground">Received Date</p>
                <div className="flex items-center gap-2 mt-1">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{new Date(notice.receivedDate).toLocaleDateString()}</span>
                </div>
              </div>

              {notice.dueDate && (
                <div>
                  <p className="text-xs text-muted-foreground">Due Date</p>
                  <div className="flex items-center gap-2 mt-1">
                    <Clock className="h-4 w-4 text-red-500" />
                    <span className="text-sm font-medium text-red-600">
                      {new Date(notice.dueDate).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs text-muted-foreground">Original File</p>
                <span className="text-sm">{notice.originalFileName}</span>
              </div>
            </CardContent>
          </Card>

          {/* Deadlines from Analysis */}
          {notice.analysis?.deadlines && notice.analysis.deadlines.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-red-500" />
                  <CardTitle className="text-base">Deadlines</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {notice.analysis.deadlines.map((deadline, idx) => (
                    <div key={idx} className="p-3 bg-red-50 rounded-lg border border-red-100">
                      <p className="text-sm font-medium text-red-800">{deadline.description}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-xs text-red-600">
                          {new Date(deadline.date).toLocaleDateString()}
                        </span>
                        <span className="text-xs text-muted-foreground capitalize">
                          {deadline.type}
                        </span>
                      </div>
                      {deadline.isExtensible && (
                        <p className="text-xs text-green-600 mt-1">Extension may be possible</p>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Human Review Reminder */}
          <Card className="bg-blue-50 border-blue-200">
            <CardContent className="pt-6">
              <div className="flex items-start gap-3">
                <Info className="h-5 w-5 text-blue-500 flex-shrink-0" />
                <div className="text-sm text-blue-800">
                  <p className="font-medium mb-1">Human Review Required</p>
                  <p className="text-blue-600">
                    AI analysis is for reference only. A qualified CA must review before taking any action.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
