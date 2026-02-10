# Loadbalancer
A project showcasing how the load is balanced through multiple servers using scheduling alogrithms in operating system
# Load Balancer System

A backend-focused system that demonstrates how incoming client requests
are distributed across multiple servers using load balancing algorithms
to improve performance, scalability, and fault tolerance.

## Tech Stack
- Java
- Spring Boot
- ReactJS
- REST APIs

## Problem Statement
When multiple clients send requests simultaneously, a single server can
become overloaded, leading to increased response time or failures.
This project solves that problem by distributing requests across
multiple backend servers.

## Features
- Distributes client requests across multiple servers
- Implements Round Robin scheduling algorithm
- Implements Least Connection algorithm
- Monitors server availability and load
- ReactJS dashboard to visualize server status and request distribution

## Load Balancing Algorithms Used
### 1. Round Robin
- Requests are assigned to servers in cyclic order
- Ensures fair distribution of load

### 2. Least Connection
- Requests are sent to the server with the least active connections
- Helps prevent server overload during high traffic

## Architecture Overview
- Client sends request to Load Balancer
- Load Balancer selects a backend server using an algorithm
- Request is forwarded to selected server
- Response is sent back to client

## How to Run
1. Clone the repository
2. Start backend servers
3. Run the Spring Boot load balancer service
4. Start the ReactJS frontend
5. Send requests and observe load distribution

## Learning Outcomes
- Understanding of load balancing concepts
- Practical implementation of scheduling algorithms
- Experience building scalable backend systems
- Hands-on with frontend–backend integration

## Future Improvements
- Add health checks for servers
- Implement weighted load balancing
- Add logging and metrics
