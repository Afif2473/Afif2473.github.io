// Descriptions for the Terraform demo. Code and plan data come from terraform-source.js.
import { SOURCE, PLAN_RESOURCES, PLAN_SUMMARY } from './terraform-source.js';

const INFO = {
  internet: {
    title: 'Public user',
    purpose: 'Visitors reach WordPress through CloudFront. The EC2 and RDS instances sit in private subnets with no route in from the internet.',
    security: ['HTTP is redirected to HTTPS at both CloudFront and the ALB'],
  },
  cloudfront: {
    title: 'CloudFront distribution',
    address: 'module.cloudfront.aws_cloudfront_distribution.this',
    purpose: 'CDN in front of the load balancer, serving visitors over HTTP/2 and HTTP/3.',
    security: ['Viewers are redirected to HTTPS', 'Connects to the ALB over HTTPS only (TLS 1.2)'],
  },
  igw: {
    title: 'Internet Gateway',
    address: 'module.vpc.aws_internet_gateway.this',
    purpose: 'Connects the VPC to the internet. Only the public route table points to it.',
    security: ['The database route table has no internet route at all'],
  },
  alb: {
    title: 'Application Load Balancer',
    address: 'module.alb_asg.aws_lb.this',
    purpose: 'Terminates HTTPS and spreads traffic across the WordPress instances in both availability zones.',
    security: ['TLS policy ELBSecurityPolicy-TLS13-1-2-2021-06', 'Port 80 only returns a 301 redirect to HTTPS', 'Drops invalid HTTP headers'],
  },
  nat: {
    title: 'NAT Gateways (one per AZ)',
    address: 'module.vpc.aws_nat_gateway.this[0], [1]',
    purpose: 'Give the private instances outbound access. Each AZ routes through its own gateway, so losing one AZ does not cut off the other.',
    security: ['Outbound only: the internet cannot open a connection to the instances'],
  },
  asg: {
    title: 'EC2 Auto Scaling Group (WordPress)',
    address: 'module.alb_asg.aws_autoscaling_group.this',
    purpose: 'Runs WordPress across two AZs: minimum 1, desired 2, maximum 4 instances. Load balancer health checks replace failed ones.',
    security: ['IMDSv2 required, with a hop limit of 1', 'Encrypted gp3 root volume', 'Accepts port 80 from the ALB security group only', 'No SSH: managed through SSM Session Manager'],
  },
  rds: {
    title: 'RDS MySQL, Multi-AZ',
    address: 'module.rds.aws_db_instance.this',
    purpose: 'The WordPress database, with a synchronous standby in the second AZ for automatic failover and 7 days of backups.',
    security: ['Encrypted at rest', 'Not publicly accessible', 'Accepts port 3306 from the EC2 security group only'],
  },
  iam: {
    title: 'IAM role (least privilege)',
    address: 'module.iam.aws_iam_role.ec2',
    purpose: 'What the WordPress instances are allowed to do in AWS, and nothing more.',
    security: ['Reads only its own SSM database parameters', 'Writes only to its own log group', 'Session Manager access, so port 22 stays closed'],
  },
  cloudwatch: {
    title: 'CloudWatch alarms',
    address: 'module.alb_asg.aws_cloudwatch_metric_alarm.cpu_high',
    purpose: 'Adds an instance when average CPU stays above 80% for 30 minutes, and removes one when it stays below 40% for 30 minutes.',
    security: ['Six 5-minute periods in a row are needed, so short spikes do not trigger scaling'],
  },
  sg: {
    title: 'Security groups (tier to tier)',
    address: 'module.vpc.aws_security_group.alb, .ec2, .rds',
    purpose: 'Each tier only accepts traffic from the tier in front of it: ALB, then EC2, then RDS.',
    security: ['Rules reference security groups, not IP ranges', 'EC2: port 80 from the ALB only', 'RDS: port 3306 from EC2 only'],
  },
  nacl: {
    title: 'Network ACLs',
    address: 'module.vpc.aws_network_acl.public, .private_app, .private_db',
    purpose: 'A second, subnet-level firewall behind the security groups, with one ACL per tier.',
    security: ['The database subnets only accept port 3306 from the app subnets'],
  },
};

export const NODES = Object.fromEntries(
  Object.entries(INFO).map(([id, info]) => [id, { ...info, ...SOURCE[id] }]),
);

// Terminal replay. `cmd` lines are typed out; others print instantly.
export const PLAN_OUTPUT = [
  { cmd: 'terraform fmt -check -recursive' },
  { out: '' },
  { cmd: 'terraform validate' },
  { out: 'Success! The configuration is valid.', cls: 'ok' },
  { out: '' },
  { cmd: 'terraform plan -out=tfplan' },
  { out: '' },
  { out: 'Terraform will perform the following actions:' },
  { out: '' },
  ...PLAN_RESOURCES.map((r) => ({ out: `  # ${r} will be created`, cls: 'add' })),
  { out: '' },
  { out: PLAN_SUMMARY, cls: 'strong' },
];
